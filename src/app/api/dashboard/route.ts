import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, serverError, unauthorized } from "@/lib/api";
import { loadForecast } from "@/lib/forecast-service";
import { getBalances } from "@/lib/balances";
import { accountToDTO, txInclude, transactionToDTO } from "@/lib/dto";
import { toEurMinor } from "@/lib/money";
import { generateAlertsForFamily, loadAlerts } from "@/lib/alerts";
import { addDaysISO } from "@/lib/dates";

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { family } = auth;
    const [{ today, forecast, dailyBurnEurMinor }, balances, members] = await Promise.all([
      loadForecast(family),
      getBalances(family.id, family.eurVndRate),
      prisma.user.findMany({
        where: { familyId: family.id, archivedAt: null },
        select: { id: true, username: true, name: true, role: true, avatar: true, color: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const accounts = await prisma.account.findMany({
      where: { familyId: family.id, archivedAt: null },
      include: { owner: { select: { username: true } } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    const accountDTOs = accounts.map((acc) => accountToDTO(acc, balances.get(acc.id)?.balanceMinor));

    const balanceByOwner: Record<string, number> = {};
    for (const member of members) balanceByOwner[member.username] = 0;
    for (const account of accountDTOs) {
      const eur = toEurMinor(account.currentBalanceMinor, account.currency, family.eurVndRate);
      const key = account.owner || "chung";
      balanceByOwner[key] = (balanceByOwner[key] ?? 0) + eur / 100;
    }

    const recentCutoff = addDaysISO(today, 31);
    const recent = await prisma.transaction.findMany({
      where: {
        familyId: family.id,
        archivedAt: null,
        OR: [{ actualDate: { not: null } }, { expectedDate: { lte: recentCutoff } }],
      },
      include: txInclude,
      orderBy: [{ actualDate: { sort: "desc", nulls: "last" } }, { expectedDate: "asc" }],
      take: 8,
    });

    // Sinh cảnh báo "lười" mỗi lần mở dashboard (nhẹ, có chống trùng 20 giờ)
    await generateAlertsForFamily(family).catch((err) => console.error("Alert generation failed:", err));
    const alerts = await loadAlerts(family.id, 8);

    const balanceByAccount = new Map(Array.from(balances.values()).map((b) => [b.account.id, b.balanceMinor]));

    return NextResponse.json({
      success: true,
      data: {
        today,
        family: {
          id: family.id,
          name: family.name,
          inviteCode: family.inviteCode,
          currency: family.currency,
          eurVndRate: family.eurVndRate,
          warningThreshold: family.warningThresholdMinor / 100,
          timezone: family.timezone,
        },
        members,
        accounts: accountDTOs,
        totalBalanceEur: forecast.totals.balanceEurMinor / 100,
        balanceByOwner,
        notificationEmail: null,
        setting: {
          eurVndRate: family.eurVndRate,
          warningThreshold: family.warningThresholdMinor / 100,
        },
        forecast: {
          today,
          safeToSpend: {
            eur: forecast.safeToSpend7EurMinor / 100,
            minor: forecast.safeToSpend7EurMinor,
          },
          bindingAccountId: forecast.bindingAccountId,
          bindingAccountName:
            forecast.accounts.find((a) => a.id === forecast.bindingAccountId)?.name ?? null,
          confidence: forecast.confidence,
          accounts: forecast.accounts.map((a) => ({
            id: a.id,
            name: a.name,
            currency: a.currency,
            color: a.color,
            startBalance: a.startBalanceMinor / 10 ** (a.currency === "VND" ? 0 : 2),
            startBalanceMinor: a.startBalanceMinor,
            endBalanceMinor: a.endBalanceMinor,
            minBalanceMinor: a.minBalanceMinor,
            minBalanceDate: a.minBalanceDate,
            deficitDate: a.deficitDate,
            lowDate: a.lowDate,
            thresholdMinor: a.thresholdMinor,
            reservedMinor: a.reservedMinor,
            headroom7EurMinor: a.headroom7EurMinor,
          })),
          totals: {
            balanceEur: forecast.totals.balanceEurMinor / 100,
            reservedEur: forecast.totals.reservedEurMinor / 100,
            income30: forecast.totals.income30EurMinor / 100,
            expense30: forecast.totals.expense30EurMinor / 100,
            net30: forecast.totals.net30EurMinor / 100,
            todayIncome: forecast.totals.todayActualIncomeEurMinor / 100,
            todayExpense: forecast.totals.todayActualExpenseEurMinor / 100,
            dailyBurn30: forecast.totals.dailyBurn30EurMinor / 100,
            thresholdEur: forecast.totals.thresholdEurMinor / 100,
            end30: forecast.totals.end30EurMinor / 100,
            end90: forecast.totals.end90EurMinor / 100,
          },
          definitions: {
            days7: "Hôm nay + 6 ngày tiếp theo",
            days30: "Hôm nay + 29 ngày tiếp theo",
            days90: "Hôm nay + 89 ngày tiếp theo",
          },
          daily: forecast.daily.map((p) => ({
            date: p.date,
            totalEur: p.totalEurMinor / 100,
            balances: p.balances,
          })),
          weekly: forecast.weekly.map((w) => ({
            weekStart: w.weekStart,
            totalEur: w.totalEurMinor / 100,
            incomeEur: w.incomeEurMinor / 100,
            expenseEur: w.expenseEurMinor / 100,
            minEur: w.minEurMinor / 100,
          })),
          nextEvents: forecast.nextEvents.slice(0, 8).map((e) => ({
            id: e.id,
            label: e.label,
            date: e.date,
            type: e.type,
            amountMinor: e.amountMinor,
            currency: accounts.find((a) => a.id === e.accountId)?.currency ?? "EUR",
            amount: e.amountMinor / 10 ** ((accounts.find((a) => a.id === e.accountId)?.currency ?? "EUR") === "VND" ? 0 : 2),
            accountId: e.accountId,
            toAccountId: e.toAccountId ?? null,
            toAmountMinor: e.toAmountMinor ?? null,
            toCurrency: accounts.find((a) => a.id === e.toAccountId)?.currency ?? null,
            certainty: e.certainty,
            source: e.source,
            occurrenceDate: e.occurrenceDate ?? null,
            scheduledItemId: e.scheduledItemId ?? null,
            categoryId: e.categoryId ?? null,
            totalMinor: e.totalMinor ?? null,
            paidMinor: e.paidMinor ?? null,
            displayDate: e.displayDate ?? null,
            overdue: e.overdue ?? false,
          })),
          dailyBurnEur: dailyBurnEurMinor / 100,
        },
        recentTransactions: recent.map((tx) => transactionToDTO(tx, balanceByAccount)),
        alerts,
      },
    });
  } catch (error) {
    return serverError("Lỗi tải dữ liệu Dashboard", error);
  }
}
