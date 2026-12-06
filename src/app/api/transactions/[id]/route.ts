import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { convertMinor, formatMoney, fxToEur, parseAmountToMinor, toEurMinor } from "@/lib/money";
import { txInclude, transactionToDTO } from "@/lib/dto";
import { isValidISODate, todayISO } from "@/lib/dates";
import { getOccurrenceForPayment } from "@/lib/occurrences";
import { transactionSnapshot, writeTransactionAudit } from "@/lib/audit";

const TYPES = ["INCOME", "EXPENSE", "TRANSFER"];
const STATUSES = ["PLANNED", "COMPLETED", "CANCELLED"];

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.transaction.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
      include: txInclude,
    });
    if (!existing) return notFound("Không tìm thấy giao dịch");

    const currency = body.currency === "VND" ? "VND" : body.currency === "EUR" ? "EUR" : existing.currency;
    const amountMinor =
      body.amount !== undefined ? parseAmountToMinor(body.amount, currency) : existing.amountMinor;
    if (amountMinor === null || amountMinor === 0) return badRequest("Số tiền không hợp lệ");

    const title = body.title !== undefined ? String(body.title).trim() : existing.title;
    if (!title) return badRequest("Tiêu đề là bắt buộc");

    const type = body.type !== undefined ? String(body.type) : existing.type;
    if (!TYPES.includes(type)) return badRequest("Loại giao dịch không hợp lệ");

    const today = todayISO(auth.family.timezone);
    const nextStatus = body.status !== undefined ? String(body.status) : existing.status;
    if (!STATUSES.includes(nextStatus)) return badRequest("Trạng thái không hợp lệ");

    const expectedDate =
      body.expectedDate !== undefined
        ? body.expectedDate
          ? String(body.expectedDate).slice(0, 10)
          : null
        : existing.expectedDate;
    let actualDate =
      body.actualDate !== undefined
        ? body.actualDate
          ? String(body.actualDate).slice(0, 10)
          : null
        : existing.actualDate;
    if (nextStatus === "COMPLETED" && !actualDate) actualDate = today;
    if (nextStatus !== "COMPLETED") actualDate = null;

    // Chỉ cho gắn vào ví thuộc đúng nhà.
    let accountId = existing.accountId;
    if (body.accountId !== undefined) {
      if (body.accountId) {
        const account = await prisma.account.findFirst({ where: { id: String(body.accountId), familyId: auth.family.id } });
        if (!account) return badRequest("Không tìm thấy ví nguồn");
        accountId = account.id;
      } else {
        accountId = null;
      }
    }
    let toAccountId = existing.toAccountId;
    let toAccountCurrency = currency;
    if (body.toAccountId !== undefined) {
      if (body.toAccountId) {
        const toAccount = await prisma.account.findFirst({ where: { id: String(body.toAccountId), familyId: auth.family.id } });
        if (!toAccount) return badRequest("Không tìm thấy ví đích");
        toAccountId = toAccount.id;
        toAccountCurrency = toAccount.currency;
      } else {
        toAccountId = null;
      }
    } else if (toAccountId) {
      const toAccount = await prisma.account.findFirst({ where: { id: toAccountId, familyId: auth.family.id } });
      toAccountCurrency = toAccount?.currency ?? currency;
    }

    let categoryId = existing.categoryId;
    if (body.categoryId !== undefined) {
      if (body.categoryId) {
        const category = await prisma.category.findFirst({
          where: { id: String(body.categoryId), familyId: auth.family.id },
        });
        if (!category) return badRequest("Không tìm thấy danh mục");
        categoryId = category.id;
      } else {
        categoryId = null;
      }
    }

    // Nếu đang sửa một khoản thanh toán của kỳ định kỳ, không cho sửa vượt
    // quá phần còn lại của kỳ (tính lại sau khi trừ chính giao dịch này).
    if (existing.scheduledItemId && existing.occurrenceDate && nextStatus === "COMPLETED") {
      const item = await prisma.scheduledItem.findFirst({
        where: { id: existing.scheduledItemId, familyId: auth.family.id },
        include: { overrides: true },
      });
      if (!item) return badRequest("Không tìm thấy khoản định kỳ của giao dịch");

      const state = await getOccurrenceForPayment({
        familyId: auth.family.id,
        item,
        occurrenceDate: existing.occurrenceDate.slice(0, 10),
        eurVndRate: auth.family.eurVndRate,
        today,
        timezone: auth.family.timezone,
      });
      if (!state) return badRequest("Kỳ này không nằm trong lịch của khoản định kỳ");

      const oldPaid =
        existing.status === "COMPLETED"
          ? convertMinor(existing.amountMinor, existing.currency, item.currency, auth.family.eurVndRate)
          : 0;
      const otherPaid = Math.max(0, state.paidMinor - oldPaid);
      const newPaid = convertMinor(amountMinor, currency, item.currency, auth.family.eurVndRate);
      const allowed = Math.max(0, state.amountMinor - otherPaid);
      if (newPaid > allowed) {
        return badRequest(
          otherPaid > 0
            ? `Kỳ này đã trả ${formatMoney(otherPaid, item.currency)}, chỉ còn ${formatMoney(allowed, item.currency)}`
            : `Số tiền vượt quá giá trị kỳ (${formatMoney(allowed, item.currency)})`
        );
      }
    }

    // Trả/thu một phần cho giao dịch PLANNED: cập nhật phần đã trả thành COMPLETED,
    // tạo giao dịch PLANNED mới cho phần còn lại ("... (Còn lại)").
    if (
      existing.status === "PLANNED" &&
      nextStatus === "COMPLETED" &&
      body.paidAmount !== undefined &&
      body.paidAmount !== null &&
      body.paidAmount !== ""
    ) {
      const paidMinor = parseAmountToMinor(body.paidAmount, currency);
      if (paidMinor === null || paidMinor <= 0) {
        return badRequest("Số tiền thực tế không hợp lệ");
      }
      if (paidMinor > existing.amountMinor) {
        return badRequest(`Số tiền vượt quá giá trị giao dịch (${formatMoney(existing.amountMinor, currency)})`);
      }

      if (paidMinor < existing.amountMinor) {
        const remainingMinor = existing.amountMinor - paidMinor;
        const rawRemainingDate = body.remainingExpectedDate
          ? String(body.remainingExpectedDate).slice(0, 10)
          : existing.expectedDate ?? today;
        const remainingExpectedDate = isValidISODate(rawRemainingDate)
          ? rawRemainingDate
          : existing.expectedDate ?? today;

        const paidToAmountMinor =
          existing.type === "TRANSFER" && existing.toAmountMinor != null
            ? Math.round((existing.toAmountMinor * paidMinor) / existing.amountMinor)
            : existing.toAmountMinor;
        const remainingToAmountMinor =
          existing.type === "TRANSFER" && existing.toAmountMinor != null && paidToAmountMinor != null
            ? existing.toAmountMinor - paidToAmountMinor
            : existing.toAmountMinor;

        const fx = fxToEur(currency, auth.family.eurVndRate);
        const remainingTitle = existing.title.endsWith(" (Còn lại)")
          ? existing.title
          : `${existing.title} (Còn lại)`;

        const [updatedPaid, createdRemaining] = await prisma.$transaction([
          prisma.transaction.update({
            where: { id },
            data: {
              amountMinor: paidMinor,
              fxToEur: fx,
              amountEurMinor: toEurMinor(paidMinor, currency, auth.family.eurVndRate),
              toAmountMinor: paidToAmountMinor,
              actualDate: actualDate ?? today,
              status: "COMPLETED",
            },
            include: txInclude,
          }),
          prisma.transaction.create({
            data: {
              familyId: auth.family.id,
              title: remainingTitle,
              type: existing.type,
              amountMinor: remainingMinor,
              currency,
              fxToEur: fx,
              amountEurMinor: toEurMinor(remainingMinor, currency, auth.family.eurVndRate),
              toAmountMinor: remainingToAmountMinor,
              accountId,
              toAccountId,
              payerId: existing.payerId,
              beneficiaryId: existing.beneficiaryId,
              categoryId,
              expectedDate: remainingExpectedDate,
              actualDate: null,
              status: "PLANNED",
              notes: existing.notes,
              iban: existing.iban,
              viite: existing.viite,
              virtualBarcode: existing.virtualBarcode,
              payeeName: existing.payeeName,
            },
            include: txInclude,
          }),
        ]);

        await Promise.all([
          writeTransactionAudit({
            familyId: auth.family.id,
            transactionId: updatedPaid.id,
            action: "UPDATE",
            actorId: auth.user.id,
            before: transactionSnapshot(existing),
            after: transactionSnapshot(updatedPaid),
          }),
          writeTransactionAudit({
            familyId: auth.family.id,
            transactionId: createdRemaining.id,
            action: "CREATE",
            actorId: auth.user.id,
            after: transactionSnapshot(createdRemaining),
          }),
        ]).catch((err) => console.error("Transaction audit failed:", err));

        return NextResponse.json({
          success: true,
          data: transactionToDTO(updatedPaid),
          remaining: transactionToDTO(createdRemaining),
        });
      }
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data: {
        title,
        type,
        amountMinor,
        currency,
        fxToEur: fxToEur(currency, auth.family.eurVndRate),
        amountEurMinor: toEurMinor(amountMinor, currency, auth.family.eurVndRate),
        toAmountMinor:
          body.toAmount !== undefined && body.toAmount !== null && body.toAmount !== ""
            ? parseAmountToMinor(body.toAmount, toAccountCurrency)
            : undefined,
        accountId,
        toAccountId,
        categoryId,
        expectedDate,
        actualDate,
        status: nextStatus,
        notes: body.notes !== undefined ? (body.notes ? String(body.notes) : null) : undefined,
        iban: body.iban !== undefined ? (body.iban ? String(body.iban) : null) : undefined,
        viite: body.viite !== undefined ? (body.viite ? String(body.viite) : null) : undefined,
        virtualBarcode:
          body.virtualBarcode !== undefined ? (body.virtualBarcode ? String(body.virtualBarcode) : null) : undefined,
        payeeName: body.payeeName !== undefined ? (body.payeeName ? String(body.payeeName) : null) : undefined,
      },
      include: txInclude,
    });

    await writeTransactionAudit({
      familyId: auth.family.id,
      transactionId: updated.id,
      action: "UPDATE",
      actorId: auth.user.id,
      before: transactionSnapshot(existing),
      after: transactionSnapshot(updated),
    }).catch((err) => console.error("Transaction audit failed:", err));

    return NextResponse.json({ success: true, data: transactionToDTO(updated) });
  } catch (error) {
    return serverError("Lỗi cập nhật giao dịch", error);
  }
}

/** Lưu trữ mềm: giữ lại lịch sử, có thể khôi phục. */
export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const existing = await prisma.transaction.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
      include: txInclude,
    });
    if (!existing) return notFound("Không tìm thấy giao dịch");

    await prisma.transaction.update({ where: { id }, data: { archivedAt: new Date() } });

    await writeTransactionAudit({
      familyId: auth.family.id,
      transactionId: id,
      action: "ARCHIVE",
      actorId: auth.user.id,
      before: transactionSnapshot(existing),
    }).catch((err) => console.error("Transaction audit failed:", err));

    return NextResponse.json({ success: true, message: "Đã xóa giao dịch" });
  } catch (error) {
    return serverError("Lỗi xóa giao dịch", error);
  }
}
