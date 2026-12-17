import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, badRequest, serverError, unauthorized } from "@/lib/api";
import { getBalances } from "@/lib/balances";
import { fxToEur, convertMinor, formatMoney, parseAmountToMinor, toEurMinor } from "@/lib/money";
import { txInclude, transactionToDTO } from "@/lib/dto";
import type { RepeatConfig } from "@/lib/schedule";
import { todayISO, isValidISODate } from "@/lib/dates";
import { getOccurrenceForPayment } from "@/lib/occurrences";
import { transactionSnapshot, writeTransactionAudit } from "@/lib/audit";
import {
  categoryInFamily,
  categoryMatchesType,
  LIMITS,
  memberLookupName,
  normalizeIban,
  readDate,
  tooLong,
} from "@/lib/validation";

async function resolveUserIds(familyId: string, usernames: (string | undefined | null)[]) {
  const clean = Array.from(new Set(usernames.filter(Boolean).map((u) => String(u).toLowerCase())));
  if (clean.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { familyId, username: { in: clean } },
    select: { id: true, username: true },
  });
  return new Map(users.map((u) => [u.username, u.id]));
}

export async function GET(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { searchParams } = new URL(req.url);
    const owner = searchParams.get("owner");
    const type = searchParams.get("type");
    const status = searchParams.get("status");
    const accountId = searchParams.get("accountId");
    const month = searchParams.get("month"); // YYYY-MM
    const limit = Math.min(Number(searchParams.get("limit") ?? 500) || 500, 1000);

    const where: Record<string, unknown> = { familyId: auth.family.id, archivedAt: null };
    const and: Record<string, unknown>[] = [];

    if (owner && owner !== "ALL") {
      const lower = owner.toLowerCase();
      and.push({ OR: [{ payer: { username: lower } }, { beneficiary: { username: lower } }] });
    }
    if (accountId) {
      and.push({ OR: [{ accountId }, { toAccountId: accountId }] });
    }
    if (type && type !== "ALL") where.type = type;
    if (status && status !== "ALL") where.status = status;
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      and.push({
        OR: [{ expectedDate: { startsWith: month } }, { actualDate: { startsWith: month } }],
      });
    }
    if (and.length > 0) where.AND = and;

    const transactions = await prisma.transaction.findMany({
      where,
      include: txInclude,
      orderBy: [{ expectedDate: "desc" }, { actualDate: "desc" }, { createdAt: "desc" }],
      take: limit,
    });

    const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
    const balanceByAccount = new Map(Array.from(balances.values()).map((b) => [b.account.id, b.balanceMinor]));

    return NextResponse.json({
      success: true,
      data: transactions.map((tx) => transactionToDTO(tx, balanceByAccount)),
    });
  } catch (error) {
    return serverError("Lỗi tải danh sách giao dịch", error);
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    const type = ["INCOME", "EXPENSE", "TRANSFER"].includes(body.type) ? body.type : "EXPENSE";
    const currency = body.currency === "VND" ? "VND" : "EUR";
    const amountMinor = parseAmountToMinor(body.amount, currency);

    if (!title) return badRequest("Tiêu đề là bắt buộc");
    if (tooLong(title, LIMITS.title)) return badRequest("Tiêu đề quá dài (tối đa 160 ký tự)");
    if (amountMinor === null || amountMinor <= 0) return badRequest("Số tiền phải lớn hơn 0");

    const notes = body.notes ? String(body.notes) : null;
    const payeeName = body.payeeName ? String(body.payeeName).trim() : null;
    const viite = body.viite ? String(body.viite).trim() : null;
    const virtualBarcode = body.virtualBarcode ? String(body.virtualBarcode).trim() : null;
    const iban = normalizeIban(body.iban);
    if (notes && tooLong(notes, LIMITS.notes)) return badRequest("Ghi chú quá dài");
    if (payeeName && tooLong(payeeName, LIMITS.payeeName)) return badRequest("Tên người nhận quá dài");
    if (viite && (!/^\d{1,20}$/.test(viite) || tooLong(viite, LIMITS.viite))) {
      return badRequest("Mã viite phải là chữ số, tối đa 20 ký tự");
    }
    if (virtualBarcode && tooLong(virtualBarcode, LIMITS.virtualBarcode)) {
      return badRequest("Mã vạch ảo quá dài");
    }
    if (body.iban && !iban) return badRequest("IBAN không hợp lệ");

    let account = body.accountId
      ? await prisma.account.findFirst({
          where: { id: String(body.accountId), familyId: auth.family.id, archivedAt: null },
        })
      : null;
    if (body.accountId && !account) return badRequest("Ví nguồn không thuộc nhà này hoặc đã lưu trữ");

    let toAccount = body.toAccountId
      ? await prisma.account.findFirst({
          where: { id: String(body.toAccountId), familyId: auth.family.id, archivedAt: null },
        })
      : null;
    if (body.toAccountId && !toAccount) return badRequest("Ví đích không thuộc nhà này hoặc đã lưu trữ");
    if (type === "TRANSFER") {
      if (!toAccount) return badRequest("Chuyển tiền cần chọn ví đích");
      if (account && account.id === toAccount.id) return badRequest("Ví nguồn và ví đích phải khác nhau");
    }

    const payerKey = memberLookupName(body.payer);
    const beneficiaryKey = memberLookupName(body.beneficiary);
    const userIds = await resolveUserIds(auth.family.id, [payerKey, beneficiaryKey]);
    if (payerKey && !userIds.has(payerKey)) {
      return badRequest("Người trả không thuộc nhà này");
    }
    if (beneficiaryKey && !userIds.has(beneficiaryKey)) {
      return badRequest("Người nhận không thuộc nhà này");
    }
    // Không gửi trường người trả = mặc định người đang đăng nhập.
    // Gửi "chung" hoặc chuỗi rỗng = khoản của cả gia đình (không gắn thành viên).
    const payerId =
      body.payer === undefined
        ? auth.user.id
        : payerKey
        ? userIds.get(payerKey) ?? null
        : null;
    const beneficiaryId = beneficiaryKey ? userIds.get(beneficiaryKey) ?? null : null;

    let categoryId: string | null = null;
    if (body.categoryId) {
      const category = await categoryInFamily(auth.family.id, String(body.categoryId));
      if (!category) return badRequest("Danh mục không thuộc nhà này");
      if (!categoryMatchesType(category.type, type)) {
        return badRequest("Danh mục không phù hợp với loại giao dịch");
      }
      categoryId = category.id;
    }

    const today = todayISO(auth.family.timezone);
    let expectedDate = body.expectedDate ? readDate(body.expectedDate) : today;
    if (!expectedDate) return badRequest("Ngày dự kiến không hợp lệ");
    let actualDate = body.actualDate ? readDate(body.actualDate) : null;
    if (body.actualDate && !actualDate) return badRequest("Ngày thực tế không hợp lệ");

    const requestedStatus = body.status ? String(body.status) : null;
    if (requestedStatus && !["PLANNED", "COMPLETED", "CANCELLED"].includes(requestedStatus)) {
      return badRequest("Trạng thái không hợp lệ");
    }
    let status =
      requestedStatus === "COMPLETED" || actualDate
        ? "COMPLETED"
        : requestedStatus === "PLANNED" || requestedStatus === "CANCELLED"
        ? requestedStatus
        : expectedDate < today
        ? "COMPLETED"
        : "PLANNED";

    const fx = fxToEur(currency, auth.family.eurVndRate);
    const amountEurMinor = toEurMinor(amountMinor, currency, auth.family.eurVndRate);
    let toAmountMinor: number | null = null;
    if (type === "TRANSFER" && toAccount) {
      if (body.toAmount !== undefined && body.toAmount !== null && body.toAmount !== "") {
        toAmountMinor = parseAmountToMinor(body.toAmount, toAccount.currency);
        if (toAmountMinor === null || toAmountMinor <= 0) return badRequest("Số tiền nhận không hợp lệ");
      } else {
        // Chuyển khác tiền tệ mà không nhập số nhận: quy đổi theo tỷ giá của nhà.
        const sourceCurrency = account?.currency ?? currency;
        toAmountMinor =
          sourceCurrency === toAccount.currency
            ? amountMinor
            : toAccount.currency === "VND"
            ? Math.round((amountEurMinor / 100) * auth.family.eurVndRate)
            : amountEurMinor;
      }
    }

    const repeat = body.repeat as RepeatConfig | undefined;

    // Trả góp / lặp nhiều kỳ: tạo MỘT khoản định kỳ hữu hạn, các kỳ sinh lười.
    if (repeat && Number(repeat.repeatCount) > 1) {
      if (!account) return badRequest("Vui lòng chọn ví cho khoản trả góp");
      const count = Math.min(Math.max(Math.floor(Number(repeat.repeatCount)), 2), 120);
      const startDate = expectedDate;
      const [y, m, d] = startDate.split("-").map(Number);

      let recurrence = "MONTHLY";
      let daysOfMonth: number[] = [Math.min(Math.max(Math.floor(Number(repeat.fixedDay) || d), 1), 31)];
      let dayOfWeek: number | null = null;

      if (repeat.mode === "MULTI_DAYS_MONTHLY") {
        recurrence = "MULTI_DAY_MONTHLY";
        daysOfMonth = (repeat.selectedDays ?? [d]).map((n) => Math.min(Math.max(Math.floor(n), 1), 31));
      } else if (repeat.intervalUnit === "WEEK") {
        recurrence = "WEEKLY";
        dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
        daysOfMonth = [];
      } else if (repeat.intervalUnit === "BIWEEKLY") {
        recurrence = "BIWEEKLY";
        dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
        daysOfMonth = [];
      }

      const item = await prisma.scheduledItem.create({
        data: {
          familyId: auth.family.id,
          title,
          type,
          amountMinor,
          amountMode: "FIXED",
          currency,
          fxToEur: fx,
          toAmountMinor,
          accountId: account?.id ?? null,
          toAccountId: toAccount?.id ?? null,
          payerId,
          beneficiaryId,
          recurrence,
          dayOfWeek,
          daysOfMonth,
          startDate,
          endType: "COUNT",
          endCount: count,
          shiftToBusinessDay: false,
          categoryId,
          notes,
          iban,
          viite,
          virtualBarcode,
          payeeName,
        },
        include: { account: true, toAccount: true, category: true, payer: true, beneficiary: true, overrides: true },
      });

      return NextResponse.json({
        success: true,
        data: {
          id: item.id,
          title: item.title,
          type: item.type,
          recurrence: item.recurrence,
          endCount: item.endCount,
          startDate: item.startDate,
        },
        count: count,
        message: `Đã tạo khoản trả góp ${count} kỳ`,
      });
    }

    // Ghi nhận một kỳ của khoản định kỳ: cho phép trả một phần, phần còn lại
    // vẫn nằm trong dự báo (có thể hẹn ngày trả sau).
    let scheduledItemId: string | null = null;
    let occurrenceDate: string | null = null;
    if (body.recurringRuleId) {
      const item = await prisma.scheduledItem.findFirst({
        where: { id: String(body.recurringRuleId), familyId: auth.family.id, archivedAt: null },
        include: { overrides: true },
      });
      if (!item) return badRequest("Không tìm thấy khoản định kỳ");

      const rawDate = String(body.occurrenceDate ?? "").slice(0, 10);
      if (!isValidISODate(rawDate)) return badRequest("Thiếu hoặc sai ngày kỳ cần ghi nhận");

      const state = await getOccurrenceForPayment({
        familyId: auth.family.id,
        item,
        occurrenceDate: rawDate,
        eurVndRate: auth.family.eurVndRate,
        today,
        timezone: auth.family.timezone,
      });
      if (!state) return badRequest("Kỳ này không nằm trong lịch của khoản định kỳ");
      if (state.skipped) return badRequest("Kỳ này đã được bỏ");
      if (state.remainingMinor <= 0) return badRequest("Kỳ này đã được thanh toán đủ");

      const paidInItem = convertMinor(amountMinor, currency, item.currency, auth.family.eurVndRate);
      if (paidInItem <= 0) return badRequest("Số tiền thanh toán không hợp lệ");
      if (paidInItem > state.remainingMinor) {
        return badRequest(
          state.paidMinor > 0
            ? `Kỳ này đã trả ${formatMoney(state.paidMinor, item.currency)}, chỉ còn ${formatMoney(
                state.remainingMinor,
                item.currency
              )}. Hãy tải lại trang để cập nhật số liệu.`
            : `Số tiền vượt quá phần còn lại (${formatMoney(state.remainingMinor, item.currency)})`
        );
      }
      const remainingAfter = state.remainingMinor - paidInItem;

      const deferredRaw = body.deferredDate ? String(body.deferredDate).slice(0, 10) : null;
      if (deferredRaw && !isValidISODate(deferredRaw)) return badRequest("Ngày hẹn trả không hợp lệ");

      if (remainingAfter > 0 && deferredRaw) {
        await prisma.occurrenceOverride.upsert({
          where: {
            scheduledItemId_occurrenceDate: {
              scheduledItemId: item.id,
              occurrenceDate: state.occurrenceDate,
            },
          },
          create: {
            familyId: auth.family.id,
            scheduledItemId: item.id,
            occurrenceDate: state.occurrenceDate,
            deferredDate: deferredRaw,
          },
          update: { deferredDate: deferredRaw },
        });
      } else if (remainingAfter <= 0) {
        await prisma.occurrenceOverride.updateMany({
          where: { familyId: auth.family.id, scheduledItemId: item.id, occurrenceDate: state.occurrenceDate },
          data: { deferredDate: null },
        });
      }

      scheduledItemId = item.id;
      occurrenceDate = state.occurrenceDate;
      expectedDate = state.dueDate;
      status = "COMPLETED";
      actualDate = actualDate ?? today;

      // Nếu người dùng không chọn ví, dùng ví mặc định của khoản định kỳ.
      if (!account && item.accountId) {
        account = await prisma.account.findFirst({
          where: { id: item.accountId, familyId: auth.family.id, archivedAt: null },
        });
      }
      if (!toAccount && item.toAccountId) {
        toAccount = await prisma.account.findFirst({
          where: { id: item.toAccountId, familyId: auth.family.id, archivedAt: null },
        });
      }
    }

    const tx = await prisma.transaction.create({
      data: {
        familyId: auth.family.id,
        title,
        type,
        amountMinor,
        currency,
        fxToEur: fx,
        amountEurMinor,
        toAmountMinor,
        accountId: account?.id ?? null,
        toAccountId: toAccount?.id ?? null,
        payerId,
        beneficiaryId,
        expectedDate,
        actualDate: status === "COMPLETED" ? actualDate ?? expectedDate : null,
        status,
        categoryId,
        scheduledItemId,
        occurrenceDate,
        notes,
        iban,
        viite,
        virtualBarcode,
        payeeName,
      },
      include: txInclude,
    });

    const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
    const balanceByAccount = new Map(Array.from(balances.values()).map((b) => [b.account.id, b.balanceMinor]));

    await writeTransactionAudit({
      familyId: auth.family.id,
      transactionId: tx.id,
      action: "CREATE",
      actorId: auth.user.id,
      after: transactionSnapshot(tx),
    }).catch((err) => console.error("Transaction audit failed:", err));

    return NextResponse.json({ success: true, data: transactionToDTO(tx, balanceByAccount) });
  } catch (error) {
    // Chống trùng kỳ đã ghi nhận
    if (error instanceof Error && /Unique constraint|P2002/i.test(error.message)) {
      return badRequest("Kỳ này đã được ghi nhận trước đó");
    }
    return serverError("Lỗi thêm giao dịch", error);
  }
}
