import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, serverError, unauthorized } from "@/lib/api";
import { getBalances } from "@/lib/balances";
import { fxToEur, parseAmountToMinor } from "@/lib/money";
import { scheduledInclude, scheduledToDTO } from "@/lib/dto";
import { todayISO } from "@/lib/dates";
import { mapFrequencyToRecurrence } from "@/lib/recurrence";
import {
  categoryInFamily,
  categoryMatchesType,
  isReasonableISODate,
  LIMITS,
  memberLookupName,
  normalizeIban,
  readDate,
  tooLong,
} from "@/lib/validation";

async function resolveUsers(familyId: string, usernames: (string | undefined | null)[]) {
  const clean = Array.from(new Set(usernames.filter(Boolean).map((u) => String(u).toLowerCase())));
  if (clean.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { familyId, username: { in: clean } },
    select: { id: true, username: true },
  });
  return new Map(users.map((u) => [u.username, u.id]));
}

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const items = await prisma.scheduledItem.findMany({
    where: { familyId: auth.family.id, archivedAt: null },
    include: scheduledInclude,
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
  });

  const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
  const balanceByAccount = new Map(Array.from(balances.values()).map((b) => [b.account.id, b.balanceMinor]));

  return NextResponse.json({
    success: true,
    data: items.map((item) => scheduledToDTO(item, balanceByAccount)),
  });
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
    const startDate = body.startDate ? readDate(body.startDate) : todayISO(auth.family.timezone);

    if (!title) return badRequest("Tiêu đề là bắt buộc");
    if (tooLong(title, LIMITS.title)) return badRequest("Tiêu đề quá dài (tối đa 160 ký tự)");
    if (amountMinor === null || amountMinor <= 0) return badRequest("Số tiền phải lớn hơn 0");
    if (!startDate) return badRequest("Ngày bắt đầu không hợp lệ");

    const account = body.accountId
      ? await prisma.account.findFirst({
          where: { id: String(body.accountId), familyId: auth.family.id, archivedAt: null },
        })
      : null;
    if (body.accountId && !account) return badRequest("Ví không thuộc nhà này hoặc đã lưu trữ");
    const toAccount = body.toAccountId
      ? await prisma.account.findFirst({
          where: { id: String(body.toAccountId), familyId: auth.family.id, archivedAt: null },
        })
      : null;
    if (body.toAccountId && !toAccount) return badRequest("Ví đích không thuộc nhà này hoặc đã lưu trữ");
    if (type === "TRANSFER" && !toAccount) return badRequest("Chuyển tiền cần chọn ví đích");
    if (account && toAccount && account.id === toAccount.id) {
      return badRequest("Ví nguồn và ví đích phải khác nhau");
    }

    const payerKey = memberLookupName(body.payer);
    const beneficiaryKey = memberLookupName(body.beneficiary);
    const userIds = await resolveUsers(auth.family.id, [payerKey, beneficiaryKey]);
    if (payerKey && !userIds.has(payerKey)) {
      return badRequest("Người trả không thuộc nhà này");
    }
    if (beneficiaryKey && !userIds.has(beneficiaryKey)) {
      return badRequest("Người nhận không thuộc nhà này");
    }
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
      if (categoryMatchesType(category.type, type)) categoryId = category.id;
      else return badRequest("Danh mục không phù hợp với loại khoản định kỳ");
    }

    const notes = body.notes ? String(body.notes) : null;
    const payeeName = body.payeeName ? String(body.payeeName).trim() : null;
    const viite = body.viite ? String(body.viite).trim() : null;
    const virtualBarcode = body.virtualBarcode ? String(body.virtualBarcode).trim() : null;
    const iban = normalizeIban(body.iban);
    if (notes && tooLong(notes, LIMITS.notes)) return badRequest("Ghi chú quá dài");
    if (payeeName && tooLong(payeeName, LIMITS.payeeName)) return badRequest("Tên người nhận quá dài");
    if (viite && !/^\d{1,20}$/.test(viite)) return badRequest("Mã viite phải là chữ số");
    if (virtualBarcode && tooLong(virtualBarcode, LIMITS.virtualBarcode)) return badRequest("Mã vạch ảo quá dài");
    if (body.iban && !iban) return badRequest("IBAN không hợp lệ");

    const mapped = mapFrequencyToRecurrence(body);
    const endCount = body.endCount ? Math.min(Math.max(Number(body.endCount), 1), 400) : null;
    const endDate = body.endDate ? readDate(body.endDate) : null;
    if (body.endDate && !endDate) return badRequest("Ngày kết thúc không hợp lệ");
    const endType = endCount ? "COUNT" : endDate ? "UNTIL_DATE" : "NEVER";
    const rawSkipDates: unknown[] = Array.isArray(body.skipDates) ? body.skipDates : [];
    const skipDates = rawSkipDates.map((d) => String(d).slice(0, 10));
    if (skipDates.some((d) => !isReasonableISODate(d))) return badRequest("Có ngày bỏ kỳ không hợp lệ");

    const item = await prisma.scheduledItem.create({
      data: {
        familyId: auth.family.id,
        title,
        type,
        amountMinor,
        amountMode: body.amountMode === "ESTIMATED" || body.amountMode === "LEARNED" ? body.amountMode : "FIXED",
        currency,
        fxToEur: fxToEur(currency, auth.family.eurVndRate),
        accountId: account?.id ?? null,
        toAccountId: toAccount?.id ?? null,
        payerId,
        beneficiaryId,
        recurrence: mapped.recurrence,
        daysOfMonth: mapped.daysOfMonth,
        dayOfWeek: mapped.dayOfWeek,
        monthOfYear: body.monthOfYear ? Math.min(Math.max(Math.floor(Number(body.monthOfYear)), 1), 12) : null,
        startDate,
        endType,
        endCount,
        endDate,
        shiftToBusinessDay: body.shiftToBusinessDay !== false,
        skipDates,
        categoryId,
        notes,
        iban,
        viite,
        virtualBarcode,
        payeeName,
      },
      include: scheduledInclude,
    });

    return NextResponse.json({ success: true, data: scheduledToDTO(item) });
  } catch (error) {
    return serverError("Lỗi tạo khoản định kỳ", error);
  }
}
