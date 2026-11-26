import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const existingRule = await prisma.recurringRule.findUnique({
      where: { id },
    });

    if (!existingRule) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy khoản định kỳ" },
        { status: 404 }
      );
    }

    // Xóa các giao dịch dự kiến (PLANNED) phát sinh từ khoản định kỳ này
    await prisma.transaction.deleteMany({
      where: {
        recurringRuleId: id,
        status: "PLANNED",
      },
    });

    // Xóa quy tắc định kỳ
    await prisma.recurringRule.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: `Đã xóa khoản định kỳ "${existingRule.title}" và các lịch dự kiến liên quan`,
    });
  } catch (error) {
    console.error("Delete recurring rule error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi xóa khoản định kỳ" },
      { status: 500 }
    );
  }
}
