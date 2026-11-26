import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const owner = searchParams.get("owner"); // UY, HUE, QUAN, ALL
    const type = searchParams.get("type"); // INCOME, EXPENSE, ALL
    const status = searchParams.get("status"); // PLANNED, COMPLETED, ALL

    const where: Record<string, unknown> = {};

    if (owner && owner !== "ALL") {
      where.OR = [
        { payer: owner },
        { beneficiary: owner },
      ];
    }

    if (type && type !== "ALL") {
      where.type = type;
    }

    if (status && status !== "ALL") {
      where.status = status;
    }

    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        account: true,
        category: true,
        recurringRule: true,
      },
      orderBy: [
        { expectedDate: "desc" },
        { actualDate: "desc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({ success: true, data: transactions });
  } catch (error) {
    console.error("Fetch transactions error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tải danh sách giao dịch" },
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
      expectedDate,
      actualDate,
      status = "PLANNED",
      accountId,
      categoryId,
      notes,
      iban,
      viite,
      virtualBarcode,
    } = body;

    if (!title || !amount) {
      return NextResponse.json(
        { success: false, error: "Tiêu đề và số tiền là bắt buộc" },
        { status: 400 }
      );
    }

    const parsedAmount = parseFloat(amount);
    const setting = (await prisma.setting.findFirst()) || { eurVndRate: 27000 };
    const amountInEur =
      currency === "VND" ? parsedAmount / setting.eurVndRate : parsedAmount;

    // 1. Tạo giao dịch
    const newTx = await prisma.transaction.create({
      data: {
        title,
        type,
        amount: parsedAmount,
        currency,
        amountInEur,
        payer,
        beneficiary,
        expectedDate: expectedDate ? new Date(expectedDate) : new Date(),
        actualDate: actualDate ? new Date(actualDate) : (status === "COMPLETED" ? new Date() : null),
        status,
        accountId: accountId || null,
        categoryId: categoryId || null,
        notes: notes || null,
        iban: iban || null,
        viite: viite || null,
        virtualBarcode: virtualBarcode || null,
      },
      include: {
        account: true,
        category: true,
      },
    });

    // 2. Nếu trạng thái là COMPLETED và có tài khoản, cập nhật số dư tài khoản
    if (status === "COMPLETED" && accountId) {
      const delta = type === "INCOME" ? parsedAmount : -parsedAmount;
      await prisma.account.update({
        where: { id: accountId },
        data: {
          currentBalance: { increment: delta },
        },
      });
    }

    return NextResponse.json({ success: true, data: newTx });
  } catch (error) {
    console.error("Create transaction error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi thêm giao dịch" },
      { status: 500 }
    );
  }
}
