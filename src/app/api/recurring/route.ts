import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const rules = await prisma.recurringRule.findMany({
      include: {
        account: true,
        category: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ success: true, data: rules });
  } catch (error) {
    console.error("Fetch recurring rules error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tải danh mục định kỳ" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title,
      type,
      amount,
      currency = "EUR",
      payer = "UY",
      beneficiary = "CHUNG",
      frequency = "MONTHLY",
      dueDay = 1,
      startDate,
      endDate,
      accountId,
      categoryId,
      iban,
      payeeName,
      viite,
      virtualBarcode,
      notes,
    } = body;

    if (!title || !amount) {
      return NextResponse.json(
        { success: false, error: "Tiêu đề và số tiền là bắt buộc" },
        { status: 400 }
      );
    }

    const newRule = await prisma.recurringRule.create({
      data: {
        title,
        type,
        amount: parseFloat(amount),
        currency,
        payer,
        beneficiary,
        frequency,
        dueDay: parseInt(dueDay, 10),
        startDate: startDate ? new Date(startDate) : new Date(),
        endDate: endDate ? new Date(endDate) : null,
        accountId: accountId || null,
        categoryId: categoryId || null,
        iban: iban || null,
        payeeName: payeeName || null,
        viite: viite || null,
        virtualBarcode: virtualBarcode || null,
        notes: notes || null,
        active: true,
      },
    });

    return NextResponse.json({ success: true, data: newRule });
  } catch (error) {
    console.error("Create recurring rule error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tạo quy tắc định kỳ" },
      { status: 500 }
    );
  }
}
