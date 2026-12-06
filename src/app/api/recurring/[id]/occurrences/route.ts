import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { addDaysISO, todayISO } from "@/lib/dates";
import { getOccurrenceStates } from "@/lib/occurrences";

/**
 * Danh sách các kỳ của một khoản định kỳ, kèm số đã trả / còn lại.
 * Mặc định lấy từ 60 ngày trước đến 120 ngày sau để thấy cả kỳ quá hạn.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const today = todayISO(auth.family.timezone);
    const from = searchParams.get("from") ?? addDaysISO(today, -60);
    const to = searchParams.get("to") ?? addDaysISO(today, 120);

    const item = await prisma.scheduledItem.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
      include: { overrides: true },
    });
    if (!item) return notFound("Không tìm thấy khoản định kỳ");

    const occurrences = await getOccurrenceStates({
      familyId: auth.family.id,
      item,
      from,
      to,
      eurVndRate: auth.family.eurVndRate,
      today,
    });

    return NextResponse.json({ success: true, data: occurrences });
  } catch (error) {
    return serverError("Lỗi tải các kỳ định kỳ", error);
  }
}
