import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateInstallmentDates, getLocalTodayISO, RepeatConfig } from "@/lib/schedule";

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

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

    // 1. Nếu có cấu hình lặp nhiều lần / trả góp
    if (repeat && repeat.repeatCount && repeat.repeatCount > 1) {
      const startStr =
        expectedDate || actualDate || getLocalTodayISO();
      const dates = generateInstallmentDates(startStr, repeat);

      if (dates.length === 0) {
        return NextResponse.json(
          { success: false, error: "Ngày bắt đầu hoặc cấu hình lặp không hợp lệ" },
          { status: 400 }
        );
      }

      const createdList = await prisma.$transaction(async (tx) => {
        const list = [];
        let completedBalanceDelta = 0;

        for (let i = 0; i < dates.length; i++) {
          // Ngày trong quá khứ (hôm qua trở về trước) -> đã hoàn thành; hôm nay & tương lai -> chưa thực hiện
          const isPast = dates[i] < todayStart;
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
              actualDate: isPast ? dates[i] : null,
              status: isPast ? "COMPLETED" : "PLANNED",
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
          if (isPast) {
            completedBalanceDelta += type === "INCOME" ? parsedAmount : -parsedAmount;
          }
          list.push(item);
        }

        if (completedBalanceDelta !== 0 && accountId) {
          await tx.account.update({
            where: { id: accountId },
            data: { currentBalance: { increment: completedBalanceDelta } },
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
    // Nếu xác nhận trực tiếp từ quy tắc định kỳ kèm actualDate -> cho phép COMPLETED ngay
    const isExplicitRecurringConfirm = Boolean(
      recurringRuleId && status === "COMPLETED" && actualDate
    );

    const rawDateStr = (actualDate || expectedDate || getLocalTodayISO()).slice(0, 10);
    const parsedTxDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDateStr)
      ? new Date(`${rawDateStr}T12:00:00`)
      : new Date(actualDate || expectedDate || now);
    const isPastDate = parsedTxDate < todayStart;

    const finalStatus = isExplicitRecurringConfirm
      ? "COMPLETED"
      : isPastDate
      ? "COMPLETED"
      : "PLANNED";
    const finalActualDate =
      finalStatus === "COMPLETED"
        ? isExplicitRecurringConfirm
          ? parsedTxDate
          : parsedTxDate
        : null;
    const finalExpectedDate = expectedDate
      ? /^\d{4}-\d{2}-\d{2}$/.test(expectedDate.slice(0, 10)) && expectedDate.length <= 10
        ? new Date(`${expectedDate.slice(0, 10)}T12:00:00`)
        : new Date(expectedDate)
      : parsedTxDate;

    const newTx = await prisma.transaction.create({
      data: {
        title: title.trim(),
        type,
        amount: parsedAmount,
        currency,
        amountInEur,
        payer: finalPayer,
        beneficiary: (beneficiary || "chung").toLowerCase(),
        expectedDate: finalExpectedDate,
        actualDate: finalActualDate,
        status: finalStatus,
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

    // 3. Chỉ cộng/trừ số dư tài khoản khi đã thực hiện (có ngày thực hiện thực tế)
    if (finalStatus === "COMPLETED" && finalActualDate && accountId) {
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
