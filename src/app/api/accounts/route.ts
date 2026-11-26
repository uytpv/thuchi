import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const accounts = await prisma.account.findMany({
      orderBy: { createdAt: "asc" },
    });
    const categories = await prisma.category.findMany({
      orderBy: { name: "asc" },
    });
    const setting = await prisma.setting.findFirst();

    return NextResponse.json({
      success: true,
      data: { accounts, categories, setting },
    });
  } catch (error) {
    console.error("Fetch accounts error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tải thông tin tài khoản" },
      { status: 500 }
    );
  }
}

// Cập nhật số dư thực tế (đối soát bank)
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { accountId, currentBalance, eurVndRate, warningThreshold } = body;

    if (accountId && currentBalance !== undefined) {
      await prisma.account.update({
        where: { id: accountId },
        data: { currentBalance: parseFloat(currentBalance) },
      });
    }

    if (eurVndRate !== undefined || warningThreshold !== undefined) {
      await prisma.setting.upsert({
        where: { id: "default" },
        update: {
          eurVndRate: eurVndRate ? parseFloat(eurVndRate) : undefined,
          warningThreshold: warningThreshold ? parseFloat(warningThreshold) : undefined,
        },
        create: {
          id: "default",
          eurVndRate: eurVndRate ? parseFloat(eurVndRate) : 27000,
          warningThreshold: warningThreshold ? parseFloat(warningThreshold) : 200,
        },
      });
    }

    return NextResponse.json({ success: true, message: "Cập nhật thành công" });
  } catch (error) {
    console.error("Update account error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi cập nhật tài khoản" },
      { status: 500 }
    );
  }
}
