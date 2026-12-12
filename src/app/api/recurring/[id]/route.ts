import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { fxToEur, parseAmountToMinor } from "@/lib/money";
import { mapFrequencyToRecurrence } from "@/lib/recurrence";
import { scheduledInclude, scheduledToDTO } from "@/lib/dto";
import {
  categoryInFamily,
  categoryMatchesType,
  isReasonableISODate,
  LIMITS,
  normalizeIban,
  readDate,
  tooLong,
} from "@/lib/validation";

const TYPES = ["INCOME", "EXPENSE", "TRANSFER"];

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.scheduledItem.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
    });
    if (!existing) return notFound("Không tìm thấy khoản định kỳ");

    const currency = body.currency === "VND" ? "VND" : body.currency === "EUR" ? "EUR" : existing.currency;
    const amountMinor =
      body.amount !== undefined ? parseAmountToMinor(body.amount, currency) : existing.amountMinor;
    if (amountMinor === null || amountMinor <= 0) return badRequest("Số tiền phải lớn hơn 0");

    const type = body.type !== undefined ? String(body.type) : existing.type;
    if (!TYPES.includes(type)) return badRequest("Loại khoản định kỳ không hợp lệ");

    let title: string | undefined;
    if (body.title !== undefined) {
      title = String(body.title).trim();
      if (!title || tooLong(title, LIMITS.title)) return badRequest("Tiêu đề không hợp lệ");
    }

    let accountId = existing.accountId;
    if (body.accountId !== undefined) {
      if (body.accountId) {
        const account = await prisma.account.findFirst({
          where: { id: String(body.accountId), familyId: auth.family.id, archivedAt: null },
        });
        if (!account) return badRequest("Ví không thuộc nhà này hoặc đã lưu trữ");
        accountId = account.id;
      } else {
        accountId = null;
      }
    }

    let toAccountId = existing.toAccountId;
    if (body.toAccountId !== undefined) {
      if (body.toAccountId) {
        const toAccount = await prisma.account.findFirst({
          where: { id: String(body.toAccountId), familyId: auth.family.id, archivedAt: null },
        });
        if (!toAccount) return badRequest("Ví đích không thuộc nhà này hoặc đã lưu trữ");
        toAccountId = toAccount.id;
      } else {
        toAccountId = null;
      }
    }
    if (type === "TRANSFER") {
      if (!toAccountId) return badRequest("Chuyển tiền cần chọn ví đích");
      if (accountId && accountId === toAccountId) return badRequest("Ví nguồn và ví đích phải khác nhau");
    }

    let categoryId = existing.categoryId;
    if (body.categoryId !== undefined) {
      if (body.categoryId) {
        const category = await categoryInFamily(auth.family.id, String(body.categoryId));
        if (!category) return badRequest("Danh mục không thuộc nhà này");
        if (!categoryMatchesType(category.type, type)) {
          return badRequest("Danh mục không phù hợp với loại khoản định kỳ");
        }
        categoryId = category.id;
      } else {
        categoryId = null;
      }
    }
    if (type === "TRANSFER") categoryId = null;

    let startDate: string | undefined;
    if (body.startDate !== undefined) {
      const parsed = readDate(body.startDate);
      if (!parsed) return badRequest("Ngày bắt đầu không hợp lệ");
      startDate = parsed;
    }

    const mapped =
      body.frequency || body.recurrence || body.dueDay !== undefined ? mapFrequencyToRecurrence(body) : null;
    const endCount =
      body.endCount !== undefined
        ? body.endCount
          ? Math.min(Math.max(Number(body.endCount), 1), 400)
          : null
        : existing.endCount;

    let endDate: string | null | undefined = undefined;
    if (body.endDate !== undefined) {
      if (body.endDate === null || body.endDate === "") {
        endDate = null;
      } else {
        const parsed = readDate(body.endDate);
        if (!parsed) return badRequest("Ngày kết thúc không hợp lệ");
        endDate = parsed;
      }
    }
    const resolvedEndDate = endDate === undefined ? existing.endDate : endDate;
    const endType =
      body.endType !== undefined ? String(body.endType) : endCount ? "COUNT" : resolvedEndDate ? "UNTIL_DATE" : "NEVER";
    if (!["NEVER", "COUNT", "UNTIL_DATE"].includes(endType)) return badRequest("Kiểu kết thúc không hợp lệ");

    let skipDates: string[] | undefined;
    if (Array.isArray(body.skipDates)) {
      const parsed: string[] = body.skipDates.map((d: unknown) => String(d).slice(0, 10));
      if (parsed.some((d) => !isReasonableISODate(d))) return badRequest("Có ngày bỏ kỳ không hợp lệ");
      skipDates = parsed;
    }

    const notes = body.notes !== undefined ? (body.notes ? String(body.notes) : null) : undefined;
    if (notes && tooLong(notes, LIMITS.notes)) return badRequest("Ghi chú quá dài");
    const payeeName =
      body.payeeName !== undefined ? (body.payeeName ? String(body.payeeName).trim() : null) : undefined;
    if (payeeName && tooLong(payeeName, LIMITS.payeeName)) return badRequest("Tên người nhận quá dài");
    const viite = body.viite !== undefined ? (body.viite ? String(body.viite).trim() : null) : undefined;
    if (viite && !/^\d{1,20}$/.test(viite)) return badRequest("Mã viite phải là chữ số");
    const virtualBarcode =
      body.virtualBarcode !== undefined
        ? body.virtualBarcode
          ? String(body.virtualBarcode).trim()
          : null
        : undefined;
    if (virtualBarcode && tooLong(virtualBarcode, LIMITS.virtualBarcode)) {
      return badRequest("Mã vạch ảo quá dài");
    }
    const iban = body.iban !== undefined ? normalizeIban(body.iban) : undefined;
    if (body.iban && !iban) return badRequest("IBAN không hợp lệ");

    let amountMode: string | undefined;
    if (body.amountMode !== undefined) {
      amountMode = ["FIXED", "ESTIMATED", "LEARNED"].includes(String(body.amountMode))
        ? String(body.amountMode)
        : undefined;
      if (!amountMode) return badRequest("Kiểu số tiền không hợp lệ");
    }

    const item = await prisma.scheduledItem.update({
      where: { id },
      data: {
        title,
        type,
        amountMinor,
        amountMode,
        currency,
        fxToEur: fxToEur(currency, auth.family.eurVndRate),
        accountId,
        toAccountId,
        categoryId,
        recurrence: mapped?.recurrence,
        daysOfMonth: mapped?.daysOfMonth,
        dayOfWeek: mapped ? mapped.dayOfWeek : undefined,
        startDate,
        endType,
        endCount,
        endDate,
        shiftToBusinessDay:
          body.shiftToBusinessDay !== undefined ? Boolean(body.shiftToBusinessDay) : undefined,
        skipDates,
        active: body.active !== undefined ? Boolean(body.active) : undefined,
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
    return serverError("Lỗi cập nhật khoản định kỳ", error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const existing = await prisma.scheduledItem.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
    });
    if (!existing) return notFound("Không tìm thấy khoản định kỳ");

    await prisma.scheduledItem.update({ where: { id }, data: { archivedAt: new Date(), active: false } });
    return NextResponse.json({ success: true, message: "Đã lưu trữ khoản định kỳ" });
  } catch (error) {
    return serverError("Lỗi lưu trữ khoản định kỳ", error);
  }
}
