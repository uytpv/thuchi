import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const setting = (await prisma.setting.findFirst()) || {
      eurVndRate: 27000,
      warningThreshold: 200,
    };

    // 1. Lấy danh sách thành viên gia đình
    const members = await prisma.user.findMany({
      where: { active: true },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        avatar: true,
        color: true,
      },
      orderBy: { createdAt: "asc" },
    });

    // 2. Lấy danh sách tài khoản
    const accounts = await prisma.account.findMany({
      orderBy: { createdAt: "asc" },
    });

    // 3. Tính tổng số dư và phân rã theo từng thành viên
    let totalBalanceEur = 0;
    const balanceByOwner: Record<string, number> = {};

    members.forEach((m) => {
      balanceByOwner[m.username.toLowerCase()] = 0;
    });
    balanceByOwner["chung"] = 0;

    accounts.forEach((acc) => {
      let balanceInEur = acc.currentBalance;
      if (acc.currency === "VND") {
        balanceInEur = acc.currentBalance / (setting.eurVndRate || 27000);
      }
      totalBalanceEur += balanceInEur;

      const ownerKey = acc.owner.toLowerCase();
      if (balanceByOwner[ownerKey] !== undefined) {
        balanceByOwner[ownerKey] += balanceInEur;
      } else {
        balanceByOwner[ownerKey] = balanceInEur;
      }
    });

    // 4. Lấy các giao dịch tương lai (Dự kiến - PLANNED)
    const now = new Date();
    const plannedTransactions = await prisma.transaction.findMany({
      where: {
        status: "PLANNED",
        expectedDate: { gte: now },
      },
      include: {
        account: true,
        category: true,
        createdBy: {
          select: { id: true, name: true, username: true, avatar: true },
        },
      },
      orderBy: { expectedDate: "asc" },
    });

    // Hàm tính toán dự báo cho một khung thời gian (days)
    const calculateForecast = (days: number) => {
      const targetDate = new Date();
      targetDate.setDate(now.getDate() + days);

      const itemsInPeriod = plannedTransactions.filter(
        (t) => t.expectedDate && t.expectedDate <= targetDate
      );

      let income = 0;
      let expense = 0;

      itemsInPeriod.forEach((t) => {
        if (t.type === "INCOME") {
          income += t.amountInEur;
        } else if (t.type === "EXPENSE") {
          expense += t.amountInEur;
        }
      });

      const netChange = income - expense;
      const projectedBalance = totalBalanceEur + netChange;

      let status = "SAFE";
      if (projectedBalance < 0) {
        status = "DEFICIT";
      } else if (projectedBalance <= setting.warningThreshold) {
        status = "WARNING";
      }

      return {
        days,
        income,
        expense,
        netChange,
        projectedBalance,
        status,
        upcomingCount: itemsInPeriod.length,
        items: itemsInPeriod,
      };
    };

    const forecast7Days = calculateForecast(7);
    const forecast15Days = calculateForecast(15);
    const forecast30Days = calculateForecast(30);

    // 5. Lấy 10 giao dịch gần đây nhất
    const recentTransactions = await prisma.transaction.findMany({
      take: 10,
      include: {
        account: true,
        category: true,
        createdBy: {
          select: { id: true, name: true, username: true, avatar: true },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    });

    return NextResponse.json({
      success: true,
      data: {
        setting,
        members,
        accounts,
        totalBalanceEur,
        balanceByOwner,
        forecast: {
          days7: forecast7Days,
          days15: forecast15Days,
          days30: forecast30Days,
        },
        recentTransactions,
      },
    });
  } catch (error) {
    console.error("Dashboard error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tải dữ liệu Dashboard" },
      { status: 500 }
    );
  }
}
