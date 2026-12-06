import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { isValidISODate } from "@/lib/dates";

/**
 * Bỏ một kỳ của khoản định kỳ (ví dụ tháng này không đóng tiền nhà).
 * Kỳ bị bỏ sẽ không xuất hiện trong dự báo; các kỳ khác giữ nguyên.
 */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const body = await req.json();
    const occurrenceDate = String(body.occurrenceDate ?? "").slice(0, 10);

    if (!isValidISODate(occurrenceDate)) return badRequest("Ngày kỳ không hợp lệ");

    const item = await prisma.scheduledItem.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
      select: { id: true },
    });
    if (!item) return notFound("Không tìm thấy khoản định kỳ");

    await prisma.occurrenceOverride.upsert({
      where: {
        scheduledItemId_occurrenceDate: { scheduledItemId: item.id, occurrenceDate },
      },
      create: {
        familyId: auth.family.id,
        scheduledItemId: item.id,
        occurrenceDate,
        skipped: true,
      },
      update: { skipped: true },
    });

    return NextResponse.json({
      success: true,
      message: `Đã bỏ kỳ ${occurrenceDate.split("-").reverse().join("/")}`,
    });
  } catch (error) {
    return serverError("Lỗi bỏ kỳ định kỳ", error);
  }
}
