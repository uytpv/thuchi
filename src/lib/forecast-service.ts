// Ghép dữ liệu DB thành dự báo dòng tiền hoàn chỉnh cho một gia đình.

import { prisma } from "./prisma";
import { getBalances, type AccountBalance } from "./balances";
import { addDaysISO, compareISO, todayISO } from "./dates";
import { buildForecast, type ForecastEvent, type ForecastResult } from "./forecast";
import { convertMinor, toEurMinor } from "./money";
import { generateOccurrences } from "./schedule";

const HORIZON = 90;

export type FamilyLike = {
  id: string;
  name: string;
  timezone: string;
  eurVndRate: number;
  warningThresholdMinor: number;
};

export type LoadedForecast = {
  today: string;
  forecast: ForecastResult;
  balances: Map<string, AccountBalance>;
  dailyBurnEurMinor: number;
};

/**
 * Ước lượng chi tiêu thường ngày (không nằm trong khoản định kỳ đã khai báo).
 * Bỏ các khoản một lần quá lớn (lớn hơn 3 lần trung vị) để tiền mua laptop/du lịch
 * không bị chia đều thành "chi tiêu hằng ngày" suốt 90 ngày.
 */
async function estimateDailyBurn(
  familyId: string,
  eurVndRate: number,
  today: string
): Promise<{ burn: number; historyMonths: number; excludedLarge: number }> {
  const from = addDaysISO(today, -90);
  const completed = await prisma.transaction.findMany({
    where: {
      familyId,
      status: "COMPLETED",
      archivedAt: null,
      actualDate: { gte: from },
    },
    select: {
      type: true,
      amountMinor: true,
      currency: true,
      scheduledItemId: true,
      actualDate: true,
    },
  });

  const months = new Set<string>();
  const expenses: number[] = [];

  for (const tx of completed) {
    if (tx.actualDate) months.add(tx.actualDate.slice(0, 7));
    if (tx.type !== "EXPENSE") continue;
    if (tx.scheduledItemId) continue; // đã nằm trong dự báo theo lịch
    expenses.push(toEurMinor(tx.amountMinor, tx.currency, eurVndRate));
  }

  let included = expenses;
  let excludedLarge = 0;
  if (expenses.length >= 4) {
    const sorted = [...expenses].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
    if (median > 0) {
      const cutoff = median * 3;
      included = expenses.filter((amount) => amount <= cutoff);
      excludedLarge = expenses.length - included.length;
    }
  }

  const expenseEur = included.reduce((sum, amount) => sum + amount, 0);
  const burn = Math.round(expenseEur / 90);
  const historyMonths = Math.min(6, months.size);
  return { burn, historyMonths, excludedLarge };
}

export async function loadForecast(family: FamilyLike): Promise<LoadedForecast> {
  const today = todayISO(family.timezone);
  const horizonEnd = addDaysISO(today, HORIZON - 1);

  const balances = await getBalances(family.id, family.eurVndRate);
  const accounts = Array.from(balances.values()).map((b) => ({
    id: b.account.id,
    name: b.account.name,
    currency: b.account.currency,
    color: b.account.color,
    balanceMinor: b.balanceMinor,
    reservedMinor: b.reservedMinor,
    thresholdMinor: b.account.warningThresholdMinor ?? family.warningThresholdMinor,
  }));

  const accountIds = accounts.map((a) => a.id);
  const defaultAccountId = accountIds[0] ?? null;

  const scheduledItems = await prisma.scheduledItem.findMany({
    where: { familyId: family.id, active: true, archivedAt: null },
    include: { overrides: true },
  });

  // Các kỳ đã trả (có thể trả nhiều lần): cộng dồn theo kỳ, quy về tiền tệ của khoản.
  const itemCurrency = new Map(scheduledItems.map((item) => [item.id, item.currency]));
  const occurrenceStart = addDaysISO(today, -60);

  const payments = await prisma.transaction.findMany({
    where: {
      familyId: family.id,
      scheduledItemId: { not: null },
      status: "COMPLETED",
      archivedAt: null,
      occurrenceDate: { not: null, gte: occurrenceStart, lte: horizonEnd },
    },
    select: { scheduledItemId: true, occurrenceDate: true, amountMinor: true, currency: true },
  });
  const paidByKey = new Map<string, number>();
  for (const tx of payments) {
    if (!tx.scheduledItemId || !tx.occurrenceDate) continue;
    const currency = itemCurrency.get(tx.scheduledItemId);
    if (!currency) continue;
    const key = `${tx.scheduledItemId}|${tx.occurrenceDate.slice(0, 10)}`;
    const paid = convertMinor(tx.amountMinor, tx.currency, currency, family.eurVndRate);
    paidByKey.set(key, (paidByKey.get(key) ?? 0) + paid);
  }

  // Kỳ đã có giao dịch PLANNED thì dự báo theo chính giao dịch đó, tránh sinh trùng.
  const plannedLinked = await prisma.transaction.findMany({
    where: {
      familyId: family.id,
      scheduledItemId: { not: null },
      status: "PLANNED",
      archivedAt: null,
      occurrenceDate: { not: null },
    },
    select: { scheduledItemId: true, occurrenceDate: true },
  });
  const plannedKeys = new Set(
    plannedLinked
      .filter((tx) => tx.scheduledItemId && tx.occurrenceDate)
      .map((tx) => `${tx.scheduledItemId}|${tx.occurrenceDate!.slice(0, 10)}`)
  );

  // Lịch sử gần nhất theo danh mục để ước lượng khoản biến động
  const historyByCategory = new Map<string, number[]>();
  const recentCompleted = await prisma.transaction.findMany({
    where: {
      familyId: family.id,
      status: "COMPLETED",
      archivedAt: null,
      type: { in: ["INCOME", "EXPENSE"] },
      actualDate: { gte: addDaysISO(today, -120) },
    },
    select: { categoryId: true, amountMinor: true, currency: true },
    orderBy: { actualDate: "desc" },
  });
  for (const tx of recentCompleted) {
    if (!tx.categoryId) continue;
    const list = historyByCategory.get(tx.categoryId) ?? [];
    if (list.length < 3) list.push(toEurMinor(tx.amountMinor, tx.currency, family.eurVndRate));
    historyByCategory.set(tx.categoryId, list);
  }

  const events: ForecastEvent[] = [];

  for (const item of scheduledItems) {
    // Khoản định kỳ gắn ví đã lưu trữ: bỏ khỏi dự báo, không dồn sang ví khác.
    if (item.accountId && !balanceAccountExists(accounts, item.accountId)) continue;
    if (item.type === "TRANSFER" && (!item.toAccountId || !balanceAccountExists(accounts, item.toAccountId))) {
      continue;
    }

    const accountId = item.accountId ?? defaultAccountId;
    const account = accounts.find((a) => a.id === accountId);

    const overridesByDate = new Map(item.overrides.map((o) => [o.occurrenceDate, o]));
    let amountMinor = item.amountMinor;
    let certainty: "fixed" | "estimated" = item.amountMode === "FIXED" ? "fixed" : "estimated";

    if (item.amountMode !== "FIXED" && item.categoryId) {
      const samples = historyByCategory.get(item.categoryId);
      if (samples && samples.length > 0) {
        const avgEur = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
        amountMinor =
          account && account.currency === "VND"
            ? Math.round((avgEur / 100) * family.eurVndRate)
            : avgEur;
        certainty = "estimated";
      }
    }

    const occurrences = generateOccurrences(item, occurrenceStart, horizonEnd);
    for (const occ of occurrences) {
      const key = `${item.id}|${occ.baseDate}`;
      if (plannedKeys.has(key)) continue;

      const override = overridesByDate.get(occ.baseDate);
      if (override?.skipped) continue;

      const totalMinor = override?.amountMinor ?? amountMinor;
      if (!totalMinor || !account || !accountId) continue;

      const paidMinor = paidByKey.get(key) ?? 0;
      const remainingMinor = totalMinor - paidMinor;
      if (remainingMinor <= 0) continue;

      // Kỳ chưa trả hết: nếu có hẹn trả phần còn lại thì dời sang ngày hẹn.
      const deferredDate = override?.deferredDate ?? null;
      const dueDate = deferredDate && compareISO(deferredDate, occ.date) >= 0 ? deferredDate : occ.date;
      const isOverdue = compareISO(dueDate, today) < 0;
      const eventDate = isOverdue ? today : dueDate;

      // Quy số tiền còn lại về đơn vị tiền tệ của ví nguồn.
      const remainingInAccount = convertMinor(remainingMinor, item.currency, account.currency, family.eurVndRate);
      const totalInAccount = convertMinor(totalMinor, item.currency, account.currency, family.eurVndRate);
      const paidInAccount = totalInAccount - remainingInAccount;

      const toAccount =
        item.type === "TRANSFER" && item.toAccountId
          ? accounts.find((a) => a.id === item.toAccountId)
          : undefined;
      const toAmountMinor =
        toAccount && item.toAmountMinor == null
          ? convertMinor(remainingInAccount, account.currency, toAccount.currency, family.eurVndRate)
          : item.toAmountMinor ?? null;

      events.push({
        id: `item_${item.id}_${occ.date}`,
        label: item.title,
        date: eventDate,
        type: item.type === "TRANSFER" ? "TRANSFER" : item.type === "INCOME" ? "INCOME" : "EXPENSE",
        amountMinor: remainingInAccount,
        accountId,
        toAccountId: item.toAccountId,
        toAmountMinor,
        certainty: override?.amountMinor ? "fixed" : certainty,
        source: override ? "override" : "scheduled",
        occurrenceDate: occ.baseDate,
        scheduledItemId: item.id,
        categoryId: item.categoryId,
        totalMinor: totalInAccount,
        paidMinor: paidInAccount > 0 ? paidInAccount : null,
        displayDate: isOverdue ? dueDate : null,
        overdue: isOverdue,
      });
    }
  }

  // Giao dịch đã lên lịch (PLANNED) — bao gồm cả các khoản quá hạn (expectedDate < today)
  const planned = await prisma.transaction.findMany({
    where: {
      familyId: family.id,
      status: "PLANNED",
      archivedAt: null,
      expectedDate: { lte: horizonEnd },
    },
    select: {
      id: true,
      title: true,
      type: true,
      amountMinor: true,
      currency: true,
      accountId: true,
      toAccountId: true,
      toAmountMinor: true,
      expectedDate: true,
      scheduledItemId: true,
      categoryId: true,
    },
  });

  for (const tx of planned) {
    if (!tx.expectedDate) continue;
    // Giao dịch gắn ví đã lưu trữ không được ảnh hưởng dự báo hay tổng thu/chi.
    if (tx.accountId && !balanceAccountExists(accounts, tx.accountId)) continue;
    if (tx.type === "TRANSFER" && (!tx.toAccountId || !balanceAccountExists(accounts, tx.toAccountId))) {
      continue;
    }
    const accountId = tx.accountId ?? defaultAccountId;
    if (!accountId) continue;
    const account = accounts.find((a) => a.id === accountId);

    const dueDate = tx.expectedDate.slice(0, 10);
    const isOverdue = compareISO(dueDate, today) < 0;
    const eventDate = isOverdue ? today : dueDate;
    const amountInAccount = account
      ? convertMinor(tx.amountMinor, tx.currency, account.currency, family.eurVndRate)
      : tx.amountMinor;

    const targetAccount =
      tx.type === "TRANSFER" && tx.toAccountId ? accounts.find((a) => a.id === tx.toAccountId) : undefined;
    const toAmountMinor =
      targetAccount && tx.toAmountMinor == null
        ? convertMinor(tx.amountMinor, tx.currency, targetAccount.currency, family.eurVndRate)
        : tx.toAmountMinor;

    events.push({
      id: `tx_${tx.id}`,
      label: tx.title,
      date: eventDate,
      type: tx.type === "TRANSFER" ? "TRANSFER" : tx.type === "INCOME" ? "PLANNED_INCOME" : "PLANNED_EXPENSE",
      amountMinor: amountInAccount,
      accountId: tx.accountId ?? accountId,
      toAccountId: tx.toAccountId,
      toAmountMinor,
      certainty: "fixed",
      source: "planned",
      categoryId: tx.categoryId,
      displayDate: isOverdue ? dueDate : null,
      overdue: isOverdue,
    });
  }

  const { burn, historyMonths } = await estimateDailyBurn(family.id, family.eurVndRate, today);

  // Các khoản đã thực hiện hôm nay: cộng vào tổng thu/chi 30 ngày (gồm hôm nay).
  // Chỉ tính giao dịch gắn ví đang hoạt động, khớp với cách tính số dư và dự báo.
  const completedToday = await prisma.transaction.findMany({
    where: {
      familyId: family.id,
      status: "COMPLETED",
      archivedAt: null,
      actualDate: today,
      type: { in: ["INCOME", "EXPENSE"] },
    },
    select: { type: true, amountMinor: true, currency: true, accountId: true },
  });
  const activeAccountIds = new Set(accountIds);
  let todayActualIncomeEurMinor = 0;
  let todayActualExpenseEurMinor = 0;
  for (const tx of completedToday) {
    if (!tx.accountId || !activeAccountIds.has(tx.accountId)) continue;
    const eur = toEurMinor(tx.amountMinor, tx.currency, family.eurVndRate);
    if (tx.type === "INCOME") todayActualIncomeEurMinor += eur;
    else todayActualExpenseEurMinor += eur;
  }

  const forecast = buildForecast({
    today,
    eurVndRate: family.eurVndRate,
    accounts,
    events,
    dailyBurnEurMinor: burn,
    historyMonths,
    todayActualIncomeEurMinor,
    todayActualExpenseEurMinor,
  });

  return { today, forecast, balances, dailyBurnEurMinor: burn };
}

function balanceAccountExists(accounts: { id: string }[], id: string): boolean {
  return accounts.some((a) => a.id === id);
}
