import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, notFound, serverError, unauthorized } from "@/lib/api";

/** Lịch sử sửa đổi của một giao dịch (nhật ký kiểm toán). */
export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const tx = await prisma.transaction.findFirst({
      where: { id, familyId: auth.family.id },
      select: { id: true },
    });
    if (!tx) return notFound("Không tìm thấy giao dịch");

    const audits = await prisma.transactionAudit.findMany({
      where: { transactionId: id, familyId: auth.family.id },
      include: { actor: { select: { name: true, username: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({
      success: true,
      data: audits.map((a) => ({
        id: a.id,
        action: a.action,
        note: a.note,
        actorName: a.actor?.name ?? a.actor?.username ?? "Hệ thống",
        createdAt: a.createdAt,
      })),
    });
  } catch (error) {
    return serverError("Lỗi tải lịch sử giao dịch", error);
  }
}
