import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const existingAccount = await prisma.account.findUnique({
      where: { id },
    });

    if (!existingAccount) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy tài khoản" },
        { status: 404 }
      );
    }

    // Xóa các giao dịch liên quan đến tài khoản này
    await prisma.transaction.deleteMany({
      where: {
        OR: [{ accountId: id }, { toAccountId: id }],
      },
    });

    // Xóa tài khoản
    await prisma.account.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: `Đã xóa tài khoản "${existingAccount.name}" và các giao dịch liên quan`,
    });
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi xóa tài khoản" },
      { status: 500 }
    );
  }
}
