import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { fxToEur, parseAmountToMinor } from "@/lib/money";
import { mapFrequencyToRecurrence } from "@/lib/recurrence";
import { scheduledInclude, scheduledToDTO } from "@/lib/dto";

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
      body.amount !== undefined ? parseAmountToMinor(body.amount, currency) ?? existing.amountMinor : existing.amountMinor;

    const mapped = body.frequency || body.recurrence || body.dueDay !== undefined ? mapFrequencyToRecurrence(body) : null;
    const endCount = body.endCount !== undefined ? (body.endCount ? Math.min(Math.max(Number(body.endCount), 1), 400) : null) : existing.endCount;
    const endDate = body.endDate !== undefined ? (body.endDate ? String(body.endDate).slice(0, 10) : null) : existing.endDate;
    const endType = body.endType !== undefined ? String(body.endType) : endCount ? "COUNT" : endDate ? "UNTIL_DATE" : "NEVER";

    const item = await prisma.scheduledItem.update({
      where: { id },
      data: {
        title: body.title !== undefined ? String(body.title).trim() : undefined,
        type: body.type !== undefined ? String(body.type) : undefined,
        amountMinor,
        amountMode: body.amountMode !== undefined ? String(body.amountMode) : undefined,
        currency,
        fxToEur: fxToEur(currency, auth.family.eurVndRate),
        accountId: body.accountId !== undefined ? (body.accountId ? String(body.accountId) : null) : undefined,
        toAccountId: body.toAccountId !== undefined ? (body.toAccountId ? String(body.toAccountId) : null) : undefined,
        categoryId: body.categoryId !== undefined ? (body.categoryId ? String(body.categoryId) : null) : undefined,
        recurrence: mapped?.recurrence,
        daysOfMonth: mapped?.daysOfMonth,
        dayOfWeek: mapped ? mapped.dayOfWeek : undefined,
        startDate: body.startDate ? String(body.startDate).slice(0, 10) : undefined,
        endType,
        endCount,
        endDate,
        shiftToBusinessDay: body.shiftToBusinessDay !== undefined ? Boolean(body.shiftToBusinessDay) : undefined,
        skipDates: Array.isArray(body.skipDates) ? body.skipDates.map((d: string) => String(d).slice(0, 10)) : undefined,
        active: body.active !== undefined ? Boolean(body.active) : undefined,
        notes: body.notes !== undefined ? (body.notes ? String(body.notes) : null) : undefined,
        iban: body.iban !== undefined ? (body.iban ? String(body.iban) : null) : undefined,
        viite: body.viite !== undefined ? (body.viite ? String(body.viite) : null) : undefined,
        virtualBarcode: body.virtualBarcode !== undefined ? (body.virtualBarcode ? String(body.virtualBarcode) : null) : undefined,
        payeeName: body.payeeName !== undefined ? (body.payeeName ? String(body.payeeName) : null) : undefined,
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
