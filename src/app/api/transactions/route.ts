import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateInstallmentDates, RepeatConfig } from "@/lib/schedule";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const owner = searchParams.get("owner"); // username hoặc ALL
    const type = searchParams.get("type"); // INCOME, EXPENSE, ALL
    const status = searchParams.get("status"); // PLANNED, COMPLETED, ALL

    const where: Record<string, unknown> = {};

    if (owner && owner !== "ALL") {
      const lowerOwner = owner.toLowerCase();
      where.OR = [
        { payer: lowerOwner },
        { beneficiary: lowerOwner },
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
        createdBy: {
          select: { id: true, name: true, username: true, avatar: true },
        },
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
    const cookieUser = req.cookies.get("thuchi_user")?.value;

    const {
      title,
      type,
      amount,
      currency = "EUR",
      payer,
      beneficiary = "chung",
      expectedDate,
      actualDate,
      status = "PLANNED",
      accountId,
      categoryId,
      notes,
      iban,
      viite,
      virtualBarcode,
      recurringRuleId,
      repeat,
    } = body as {
      title: string;
      type: string;
      amount: string | number;
      currency?: string;
      payer?: string;
      beneficiary?: string;
      expectedDate?: string;
      actualDate?: string;
      status?: string;
      accountId?: string;
      categoryId?: string;
      notes?: string;
      iban?: string;
      viite?: string;
      virtualBarcode?: string;
      recurringRuleId?: string;
      repeat?: RepeatConfig;
    };

    if (!title || !amount) {
      return NextResponse.json(
        { success: false, error: "Tiêu đề và số tiền là bắt buộc" },
        { status: 400 }
      );
    }

    // Xác định người tạo
    let createdById: string | undefined = undefined;
    const finalPayer = (payer || cookieUser || "uy").toLowerCase();

    if (cookieUser) {
      const user = await prisma.user.findUnique({ where: { username: cookieUser } });
      if (user) createdById = user.id;
    }

    const parsedAmount = parseFloat(String(amount));
    const setting = (await prisma.setting.findFirst()) || { eurVndRate: 27000 };
    const amountInEur =
      currency === "VND" ? parsedAmount / setting.eurVndRate : parsedAmount;

    // 1. Nếu có cấu hình lặp nhiều lần / trả góp
    if (repeat && repeat.repeatCount && repeat.repeatCount > 1) {
      const startStr =
        expectedDate || actualDate || new Date().toISOString().split("T")[0];
      const dates = generateInstallmentDates(startStr, repeat);

      if (dates.length === 0) {
        return NextResponse.json(
          { success: false, error: "Ngày bắt đầu hoặc cấu hình lặp không hợp lệ" },
          { status: 400 }
        );
      }

      const createdList = await prisma.$transaction(async (tx) => {
        const list = [];
        for (let i = 0; i < dates.length; i++) {
          const isFirstCompleted = i === 0 && status === "COMPLETED";
          const item = await tx.transaction.create({
            data: {
              title: `${title.trim()} (Kỳ ${i + 1}/${dates.length})`,
              type,
              amount: parsedAmount,
              currency,
              amountInEur,
              payer: finalPayer,
              beneficiary: (beneficiary || "chung").toLowerCase(),
              expectedDate: dates[i],
              actualDate: isFirstCompleted
                ? actualDate
                  ? new Date(actualDate)
                  : dates[i]
                : null,
              status: isFirstCompleted ? "COMPLETED" : "PLANNED",
              accountId: accountId || null,
              categoryId: categoryId || null,
              recurringRuleId: recurringRuleId || null,
              createdById: createdById || null,
              notes: notes || null,
              iban: iban || null,
              viite: viite || null,
              virtualBarcode: virtualBarcode || null,
            },
            include: {
              account: true,
              category: true,
              createdBy: {
                select: { id: true, name: true, username: true, avatar: true },
              },
            },
          });
          list.push(item);
        }

        if (status === "COMPLETED" && accountId) {
          const delta = type === "INCOME" ? parsedAmount : -parsedAmount;
          await tx.account.update({
            where: { id: accountId },
            data: { currentBalance: { increment: delta } },
          });
        }

        return list;
      });

      return NextResponse.json({
        success: true,
        data: createdList,
        count: createdList.length,
      });
    }

    // 2. Tạo 1 giao dịch đơn lẻ
    const newTx = await prisma.transaction.create({
      data: {
        title: title.trim(),
        type,
        amount: parsedAmount,
        currency,
        amountInEur,
        payer: finalPayer,
        beneficiary: (beneficiary || "chung").toLowerCase(),
        expectedDate: expectedDate ? new Date(expectedDate) : new Date(),
        actualDate: actualDate ? new Date(actualDate) : (status === "COMPLETED" ? new Date() : null),
        status,
        accountId: accountId || null,
        categoryId: categoryId || null,
        recurringRuleId: recurringRuleId || null,
        createdById: createdById || null,
        notes: notes || null,
        iban: iban || null,
        viite: viite || null,
        virtualBarcode: virtualBarcode || null,
      },
      include: {
        account: true,
        category: true,
        createdBy: {
          select: { id: true, name: true, username: true, avatar: true },
        },
      },
    });

    // 3. Nếu trạng thái là COMPLETED và có tài khoản, cập nhật số dư tài khoản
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
