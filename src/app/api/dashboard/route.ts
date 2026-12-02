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
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const maxForecastDate = new Date(todayStart);
    maxForecastDate.setDate(todayStart.getDate() + 30);
    maxForecastDate.setHours(23, 59, 59, 999);

    const plannedTransactions = await prisma.transaction.findMany({
      where: {
        status: "PLANNED",
        expectedDate: { gte: todayStart },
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

    // 4b. Dự phóng các khoản thu/chi định kỳ (RecurringRule) trong 30 ngày tới
    const activeRules = await prisma.recurringRule.findMany({
      where: { active: true },
      include: {
        account: true,
        category: true,
      },
    });

    const windowStart = new Date(todayStart);
    windowStart.setDate(windowStart.getDate() - 35);
    const existingRuleTxs = await prisma.transaction.findMany({
      where: {
        recurringRuleId: { not: null },
        OR: [
          { expectedDate: { gte: windowStart, lte: maxForecastDate } },
          { actualDate: { gte: windowStart, lte: maxForecastDate } },
        ],
      },
      select: {
        recurringRuleId: true,
        expectedDate: true,
        actualDate: true,
      },
    });

    const toDateKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    const recordedRuleDateKeys = new Set<string>();
    existingRuleTxs.forEach((tx) => {
      if (!tx.recurringRuleId) return;
      if (tx.expectedDate) recordedRuleDateKeys.add(`${tx.recurringRuleId}_${toDateKey(tx.expectedDate)}`);
      if (tx.actualDate) recordedRuleDateKeys.add(`${tx.recurringRuleId}_${toDateKey(tx.actualDate)}`);
    });

    const virtualRecurringItems: any[] = [];
    const rate = setting.eurVndRate || 27000;

    for (const rule of activeRules) {
      const candidateDates: Date[] = [];

      if (rule.frequency === "WEEKLY") {
        // Lặp lại mỗi Thứ Hai trong khoảng [todayStart, maxForecastDate]
        const cursor = new Date(todayStart);
        cursor.setHours(12, 0, 0, 0);
        while (cursor <= maxForecastDate) {
          if (cursor.getDay() === 1) {
            candidateDates.push(new Date(cursor));
          }
          cursor.setDate(cursor.getDate() + 1);
        }
      } else {
        // MONTHLY hoặc TWICE_MONTHLY
        const daysOfMonth: number[] = [];
        if (rule.dueDay) daysOfMonth.push(rule.dueDay);
        if (rule.frequency === "TWICE_MONTHLY" && rule.secondDueDay && rule.secondDueDay !== rule.dueDay) {
          daysOfMonth.push(rule.secondDueDay);
        }
        if (daysOfMonth.length === 0) daysOfMonth.push(1);

        for (let mOffset = 0; mOffset <= 2; mOffset++) {
          const refMonth = new Date(todayStart.getFullYear(), todayStart.getMonth() + mOffset, 1);
          const year = refMonth.getFullYear();
          const month = refMonth.getMonth();
          const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

          for (const rawDay of daysOfMonth) {
            const clampedDay = Math.min(Math.max(rawDay, 1), lastDayOfMonth);
            const d = new Date(year, month, clampedDay, 12, 0, 0, 0);
            if (d >= todayStart && d <= maxForecastDate) {
              candidateDates.push(d);
            }
          }
        }
      }

      for (const d of candidateDates) {
        if (rule.startDate) {
          const s = new Date(rule.startDate);
          s.setHours(0, 0, 0, 0);
          if (d < s) continue;
        }
        if (rule.endDate) {
          const e = new Date(rule.endDate);
          e.setHours(23, 59, 59, 999);
          if (d > e) continue;
        }

        const dateKey = toDateKey(d);
        if (recordedRuleDateKeys.has(`${rule.id}_${dateKey}`)) continue;

        const amountInEur = rule.currency === "VND" ? rule.amount / rate : rule.amount;
        virtualRecurringItems.push({
          id: `rec_${rule.id}_${dateKey}`,
          title: rule.title,
          type: rule.type,
          amount: rule.amount,
          currency: rule.currency,
          amountInEur,
          payer: rule.payer,
          beneficiary: rule.beneficiary,
          expectedDate: d.toISOString(),
          status: "PLANNED",
          notes: rule.notes || "Định kỳ tự động",
          account: rule.account,
          accountId: rule.accountId,
          category: rule.category,
          categoryId: rule.categoryId,
          recurringRuleId: rule.id,
        });
      }
    }

    const allUpcomingItems = [...plannedTransactions, ...virtualRecurringItems].sort((a, b) => {
      const da = a.expectedDate ? new Date(a.expectedDate).getTime() : 0;
      const db = b.expectedDate ? new Date(b.expectedDate).getTime() : 0;
      return da - db;
    });

    // Hàm tính toán dự báo cho một khung thời gian (days)
    const calculateForecast = (days: number) => {
      const targetDate = new Date(todayStart);
      targetDate.setDate(todayStart.getDate() + days);
      targetDate.setHours(23, 59, 59, 999);

      const itemsInPeriod = allUpcomingItems.filter(
        (t) => t.expectedDate && new Date(t.expectedDate) <= targetDate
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
