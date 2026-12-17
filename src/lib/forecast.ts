// Engine dự báo dòng tiền: nhận sự kiện đã chuẩn hóa, trả về đường số dư theo ví.

import { addDaysISO, compareISO, daysBetweenISO, eachDayISO, startOfWeekISO } from "./dates";
import { toEurMinor } from "./money";

export type ForecastAccountInput = {
  id: string;
  name: string;
  currency: string;
  color?: string | null;
  balanceMinor: number;
  reservedMinor: number;
  thresholdMinor: number;
};

export type ForecastEvent = {
  id: string;
  label: string;
  date: string; // YYYY-MM-DD
  type: "INCOME" | "EXPENSE" | "TRANSFER" | "PLANNED_INCOME" | "PLANNED_EXPENSE";
  /** Số tiền trừ/cộng ở ví nguồn, đơn vị gốc của ví. */
  amountMinor: number;
  accountId: string | null;
  toAccountId?: string | null;
  toAmountMinor?: number | null;
  /** fixed = đã biết chính xác; estimated = ước lượng từ lịch sử. */
  certainty: "fixed" | "estimated";
  source: "scheduled" | "planned" | "override";
  /** Kỳ gốc của khoản định kỳ (YYYY-MM-DD) — dùng để ghi nhận đã xong. */
  occurrenceDate?: string | null;
  scheduledItemId?: string | null;
  categoryId?: string | null;
  /** Tổng tiền của kỳ (trước khi trả một phần). */
  totalMinor?: number | null;
  /** Đã trả bao nhiêu trong kỳ này (cùng đơn vị với amountMinor). */
  paidMinor?: number | null;
  /** Ngày gốc của kỳ khi sự kiện đã quá hạn (để hiển thị). */
  displayDate?: string | null;
  overdue?: boolean;
};

export type DailyPoint = {
  date: string;
  /** Số dư từng ví. */
  balances: Record<string, number>;
  /** Tổng quy EUR minor. */
  totalEurMinor: number;
};

export type AccountForecast = {
  id: string;
  name: string;
  currency: string;
  color?: string | null;
  startBalanceMinor: number;
  reservedMinor: number;
  thresholdMinor: number;
  endBalanceMinor: number;
  minBalanceMinor: number;
  minBalanceDate: string;
  deficitDate: string | null;
  lowDate: string | null;
  /** Tiền có thể chi trong 7 ngày tới ở ví này (EUR minor), đã trừ ngưỡng + để dành. */
  headroom7EurMinor: number;
};

export type WeeklyPoint = {
  weekStart: string;
  totalEurMinor: number;
  incomeEurMinor: number;
  expenseEurMinor: number;
  minEurMinor: number;
};

export type ForecastResult = {
  today: string;
  horizonDays: number;
  accounts: AccountForecast[];
  daily: DailyPoint[];
  weekly: WeeklyPoint[];
  totals: {
    balanceEurMinor: number;
    reservedEurMinor: number;
    income30EurMinor: number;
    expense30EurMinor: number;
    net30EurMinor: number;
    /** Thu/chi đã thực hiện trong hôm nay (đã nằm trong income30/expense30). */
    todayActualIncomeEurMinor: number;
    todayActualExpenseEurMinor: number;
    /** Chi tiêu thường ngày ước tính trong 30 ngày (đã nằm trong expense30). */
    dailyBurn30EurMinor: number;
    /** Tổng ngưỡng an toàn của các ví, quy EUR minor. */
    thresholdEurMinor: number;
    end30EurMinor: number;
    end90EurMinor: number;
  };
  safeToSpend7EurMinor: number;
  /** Ví đang là "nút thắt" (ví quyết định số an toàn để chi). */
  bindingAccountId: string | null;
  nextEvents: ForecastEvent[];
  confidence: {
    level: "LOW" | "MEDIUM" | "HIGH";
    score: number; // 0..1
    historyMonths: number;
    estimatedShare: number;
  };
};

const HORIZON_DAYS = 90;

export function buildForecast(input: {
  today: string;
  eurVndRate: number;
  accounts: ForecastAccountInput[];
  events: ForecastEvent[];
  /** Chi tiêu thường ngày ước tính mỗi ngày, EUR minor. */
  dailyBurnEurMinor: number;
  historyMonths: number;
  /** Thu/chi đã thực hiện hôm nay (EUR minor) — tính vào tổng 30 ngày gồm hôm nay. */
  todayActualIncomeEurMinor?: number;
  todayActualExpenseEurMinor?: number;
}): ForecastResult {
  const {
    today,
    eurVndRate,
    accounts,
    events,
    dailyBurnEurMinor,
    historyMonths,
    todayActualIncomeEurMinor = 0,
    todayActualExpenseEurMinor = 0,
  } = input;
  // 90 ngày nghĩa là hôm nay + 89 ngày tiếp theo (đúng 90 điểm, không phải 91).
  const dates = eachDayISO(today, addDaysISO(today, HORIZON_DAYS - 1));

  const byDate = new Map<string, ForecastEvent[]>();
  for (const event of events) {
    if (compareISO(event.date, today) < 0) continue;
    if (compareISO(event.date, dates[dates.length - 1]) > 0) continue;
    const list = byDate.get(event.date) ?? [];
    list.push(event);
    byDate.set(event.date, list);
  }

  const running = new Map<string, number>();
  const minBalance = new Map<string, { value: number; date: string }>();
  const deficitDate = new Map<string, string | null>();
  const lowDate = new Map<string, string | null>();

  for (const account of accounts) {
    running.set(account.id, account.balanceMinor);
    minBalance.set(account.id, { value: account.balanceMinor, date: today });
    deficitDate.set(account.id, account.balanceMinor < 0 ? today : null);
    lowDate.set(account.id, account.balanceMinor < account.thresholdMinor ? today : null);
  }

  const daily: DailyPoint[] = [];
  // 30 ngày tính từ hôm nay (hôm nay + 29 ngày tiếp theo): gồm cả khoản đã thu/chi hôm nay.
  let income30 = todayActualIncomeEurMinor;
  let expense30 = todayActualExpenseEurMinor;

  // Phân bổ chi tiêu thường ngày (ước tính) theo tỷ trọng số dư từng ví.
  const positiveWeights = accounts.map((a) => Math.max(toEurMinor(a.balanceMinor, a.currency, eurVndRate), 0));
  const weightSum = positiveWeights.reduce((a, b) => a + b, 0);
  const burnByAccount = new Map<string, number>();
  accounts.forEach((account, i) => {
    const share = weightSum > 0 ? positiveWeights[i] / weightSum : 1 / Math.max(accounts.length, 1);
    const eurMinor = dailyBurnEurMinor * share;
    const amount =
      account.currency === "VND" ? Math.round((eurMinor / 100) * eurVndRate) : Math.round(eurMinor);
    burnByAccount.set(account.id, amount);
  });

  // Headroom thấp nhất trong 7 ngày đầu của từng ví (đã trừ chi tiêu thường ngày)
  const headroom7 = new Map<string, number>();
  for (const account of accounts) {
    headroom7.set(account.id, account.balanceMinor - account.reservedMinor - account.thresholdMinor);
  }

  for (const date of dates) {
    const dayEvents = byDate.get(date) ?? [];
    const dayIndex = daysBetweenISO(today, date);

    for (const event of dayEvents) {
      if (event.type === "TRANSFER") {
        if (event.accountId) running.set(event.accountId, (running.get(event.accountId) ?? 0) - event.amountMinor);
        if (event.toAccountId) running.set(event.toAccountId, (running.get(event.toAccountId) ?? 0) + (event.toAmountMinor ?? event.amountMinor));
        continue;
      }
      const isIncome = event.type === "INCOME" || event.type === "PLANNED_INCOME";
      if (!event.accountId) continue;
      const delta = isIncome ? event.amountMinor : -event.amountMinor;
      running.set(event.accountId, (running.get(event.accountId) ?? 0) + delta);

      if (dayIndex < 30) {
        const eur = toEurMinor(event.amountMinor, accountCurrency(accounts, event.accountId), eurVndRate);
        if (isIncome) income30 += eur;
        else expense30 += eur;
      }
    }

    // Chi tiêu thường ngày ước tính (không nằm trong các khoản định kỳ)
    for (const account of accounts) {
      const burn = burnByAccount.get(account.id) ?? 0;
      if (burn > 0) running.set(account.id, (running.get(account.id) ?? 0) - burn);
    }

    // Cập nhật min / cờ thâm hụt cho từng ví
    const balances: Record<string, number> = {};
    let totalEurMinor = 0;

    for (const account of accounts) {
      const value = running.get(account.id) ?? 0;
      balances[account.id] = value;
      totalEurMinor += toEurMinor(value, account.currency, eurVndRate);

      const currentMin = minBalance.get(account.id)!;
      if (value < currentMin.value) minBalance.set(account.id, { value, date });
      if (!deficitDate.get(account.id) && value < 0) deficitDate.set(account.id, date);
      if (!lowDate.get(account.id) && value < account.thresholdMinor) lowDate.set(account.id, date);

      if (dayIndex < 7) {
        const headroom = value - account.reservedMinor - account.thresholdMinor;
        headroom7.set(account.id, Math.min(headroom7.get(account.id) ?? headroom, headroom));
      }
    }

    daily.push({ date, balances, totalEurMinor });
  }

  const dailyBurn30EurMinor =
    dailyBurnEurMinor > 0 ? Math.round(dailyBurnEurMinor * Math.min(30, dates.length)) : 0;
  expense30 += dailyBurn30EurMinor;

  // Tổng hợp theo tuần (7 ngày/kỳ) để hiển thị 90 ngày
  const weekly: WeeklyPoint[] = [];
  for (let i = 0; i < daily.length; i += 7) {
    const chunk = daily.slice(i, i + 7);
    if (chunk.length === 0) break;
    let income = 0;
    let expense = 0;
    let min = Number.POSITIVE_INFINITY;
    for (const point of chunk) {
      min = Math.min(min, point.totalEurMinor);
      const evs = byDate.get(point.date) ?? [];
      for (const ev of evs) {
        if (ev.type === "TRANSFER") continue;
        const isIncome = ev.type === "INCOME" || ev.type === "PLANNED_INCOME";
        if (!ev.accountId) continue;
        const eur = toEurMinor(ev.amountMinor, accountCurrency(accounts, ev.accountId), eurVndRate);
        if (isIncome) income += eur;
        else expense += eur;
      }
    }
    weekly.push({
      weekStart: startOfWeekISO(chunk[0].date) < chunk[0].date ? chunk[0].date : startOfWeekISO(chunk[0].date),
      totalEurMinor: chunk[chunk.length - 1].totalEurMinor,
      incomeEurMinor: income,
      expenseEurMinor: expense + Math.round(dailyBurnEurMinor * chunk.length),
      minEurMinor: Number.isFinite(min) ? min : 0,
    });
  }

  const accountForecasts: AccountForecast[] = accounts.map((account) => {
    const min = minBalance.get(account.id)!;
    const lastPoint = daily[daily.length - 1];
    const headroom = headroom7.get(account.id) ?? account.balanceMinor - account.reservedMinor - account.thresholdMinor;
    return {
      id: account.id,
      name: account.name,
      currency: account.currency,
      color: account.color,
      startBalanceMinor: account.balanceMinor,
      reservedMinor: account.reservedMinor,
      thresholdMinor: account.thresholdMinor,
      endBalanceMinor: lastPoint?.balances[account.id] ?? account.balanceMinor,
      minBalanceMinor: min.value,
      minBalanceDate: min.date,
      deficitDate: deficitDate.get(account.id) ?? null,
      lowDate: lowDate.get(account.id) ?? null,
      headroom7EurMinor: toEurMinor(headroom, account.currency, eurVndRate),
    };
  });

  // Số an toàn để chi = tổng dư địa 7 ngày của các ví (chuyển nội bộ được coi là miễn phí).
  let safeToSpend7EurMinor = 0;
  let bindingAccountId: string | null = null;
  let lowestHeadroom = Number.POSITIVE_INFINITY;
  for (const account of accountForecasts) {
    safeToSpend7EurMinor += account.headroom7EurMinor;
    if (account.headroom7EurMinor < lowestHeadroom) {
      lowestHeadroom = account.headroom7EurMinor;
      bindingAccountId = account.id;
    }
  }
  safeToSpend7EurMinor = Math.max(0, safeToSpend7EurMinor);
  if (accounts.length === 0) bindingAccountId = null;

  const balanceEurMinor = accounts.reduce((sum, a) => sum + toEurMinor(a.balanceMinor, a.currency, eurVndRate), 0);
  const reservedEurMinor = accounts.reduce((sum, a) => sum + toEurMinor(a.reservedMinor, a.currency, eurVndRate), 0);
  const thresholdEurMinor = accounts.reduce(
    (sum, a) => sum + toEurMinor(a.thresholdMinor, a.currency, eurVndRate),
    0
  );
  const end30 = daily[Math.min(29, daily.length - 1)]?.totalEurMinor ?? balanceEurMinor;
  const end90 = daily[daily.length - 1]?.totalEurMinor ?? balanceEurMinor;

  const estimatedCount = events.filter((e) => e.certainty === "estimated").length;
  const estimatedShare = events.length ? estimatedCount / events.length : 0;
  const historyScore = Math.min(historyMonths / 3, 1);
  const score = Math.max(0, Math.min(1, historyScore * 0.7 + (1 - estimatedShare) * 0.3));
  const level = score >= 0.75 ? "HIGH" : score >= 0.4 ? "MEDIUM" : "LOW";

  const nextEvents = events
    .filter((e) => compareISO(e.date, today) >= 0)
    .sort((a, b) => compareISO(a.date, b.date))
    .slice(0, 12);

  return {
    today,
    horizonDays: HORIZON_DAYS,
    accounts: accountForecasts,
    daily,
    weekly,
    totals: {
      balanceEurMinor,
      reservedEurMinor,
      income30EurMinor: income30,
      expense30EurMinor: expense30,
      net30EurMinor: income30 - expense30,
      todayActualIncomeEurMinor,
      todayActualExpenseEurMinor,
      dailyBurn30EurMinor,
      thresholdEurMinor,
      end30EurMinor: end30,
      end90EurMinor: end90,
    },
    safeToSpend7EurMinor,
    bindingAccountId,
    nextEvents,
    confidence: { level, score, historyMonths, estimatedShare },
  };
}

function accountCurrency(accounts: ForecastAccountInput[], accountId: string | null): string {
  if (!accountId) return "EUR";
  return accounts.find((a) => a.id === accountId)?.currency ?? "EUR";
}
