"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ShieldCheck,
  Wallet,
  CalendarClock,
  ArrowRightLeft,
  Bell,
  Info,
  PlusCircle,
} from "lucide-react";
import { formatDDMMYYYY } from "@/lib/dates";

interface ForecastAccount {
  id: string;
  name: string;
  currency: string;
  color?: string | null;
  startBalanceMinor: number;
  endBalanceMinor: number;
  minBalanceMinor: number;
  minBalanceDate: string;
  deficitDate?: string | null;
  lowDate?: string | null;
  thresholdMinor: number;
  reservedMinor: number;
  headroom7EurMinor: number;
}

interface ForecastEvent {
  id: string;
  label: string;
  date: string;
  type: string;
  amount: number;
  amountMinor: number;
  currency: string;
  certainty: string;
  source: string;
  accountId?: string | null;
  toAccountId?: string | null;
  toAmountMinor?: number | null;
  toCurrency?: string | null;
  occurrenceDate?: string | null;
  scheduledItemId?: string | null;
  categoryId?: string | null;
  totalMinor?: number | null;
  paidMinor?: number | null;
  displayDate?: string | null;
  overdue?: boolean;
}

interface AlertItem {
  id: string;
  kind: string;
  severity: string;
  title: string;
  message: string;
  dueDate?: string | null;
  readAt?: string | null;
}

export interface DashboardData {
  today: string;
  family: {
    name: string;
    inviteCode: string;
    eurVndRate: number;
    warningThreshold: number;
  };
  members: { id: string; username: string; name: string; avatar?: string | null; role: string }[];
  accounts: {
    id: string;
    name: string;
    owner: string;
    currency: string;
    currentBalance: number;
    color?: string | null;
  }[];
  totalBalanceEur: number;
  forecast: {
    safeToSpend: { eur: number; minor: number };
    bindingAccountName: string | null;
    confidence: { level: "LOW" | "MEDIUM" | "HIGH"; score: number; historyMonths: number; estimatedShare: number };
    accounts: ForecastAccount[];
    totals: {
      balanceEur: number;
      reservedEur: number;
      income30: number;
      expense30: number;
      net30: number;
      todayIncome: number;
      todayExpense: number;
      dailyBurn30: number;
      thresholdEur: number;
      end30: number;
      end90: number;
    };
    definitions?: {
      days7: string;
      days30: string;
      days90: string;
    };
    daily: { date: string; totalEur: number }[];
    weekly: { weekStart: string; totalEur: number; incomeEur: number; expenseEur: number; minEur: number }[];
    nextEvents: ForecastEvent[];
    dailyBurnEur: number;
  };
  alerts: AlertItem[];
  recentTransactions: {
    id: string;
    title: string;
    type: string;
    amount: number;
    currency: string;
    payer: string;
    beneficiary: string;
    expectedDate?: string | null;
    actualDate?: string | null;
    status: string;
  }[];
}

interface Props {
  data: DashboardData;
  selectedOwner: string;
  onRefresh: () => void;
  onMarkComplete: (id: string, item?: Record<string, unknown>) => Promise<void>;
  onSkipOccurrence?: (scheduledItemId: string, occurrenceDate: string) => Promise<void>;
  onAddTransaction?: () => void;
}

const CONFIDENCE_LABEL: Record<string, { text: string; className: string; hint: string }> = {
  LOW: {
    text: "Độ tin cậy thấp",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    hint: "Chưa đủ lịch sử giao dịch. Hãy import sao kê 3 tháng để dự báo chính xác hơn.",
  },
  MEDIUM: {
    text: "Độ tin cậy trung bình",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
    hint: "Đã có một phần lịch sử. Import thêm sao kê để tăng độ chính xác.",
  },
  HIGH: {
    text: "Độ tin cậy cao",
    className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    hint: "Dựa trên lịch sử chi tiêu thực tế của gia đình.",
  },
};

function ownerLabel(value?: string | null) {
  if (!value || value.toLowerCase() === "chung") return "Gia đình";
  return value;
}

function money(amount: number, currency = "EUR", compact = false) {
  if (compact && Math.abs(amount) >= 10000) {
    return new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 1 }).format(amount / 1000) + "k €";
  }
  return new Intl.NumberFormat(currency === "VND" ? "vi-VN" : "fi-FI", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "VND" ? 0 : 2,
  }).format(amount);
}

function minorToMajor(minor: number, currency = "EUR") {
  return minor / 10 ** (currency === "VND" ? 0 : 2);
}

/** Các mốc người dùng hay hỏi trên biểu đồ 90 ngày. */
const CHART_MILESTONES = [
  { label: "7 ngày", days: 7 },
  { label: "15 ngày", days: 15 },
  { label: "30 ngày", days: 30 },
  { label: "2 tháng", days: 60 },
  { label: "3 tháng", days: 90 },
] as const;

const DashboardView: React.FC<Props> = ({
  data,
  selectedOwner,
  onMarkComplete,
  onSkipOccurrence,
  onAddTransaction,
}) => {
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [activeMilestoneLabel, setActiveMilestoneLabel] = useState("30 ngày");
  const f = data.forecast;
  const confidence = CONFIDENCE_LABEL[f.confidence.level] ?? CONFIDENCE_LABEL.LOW;

  const filteredAccounts = useMemo(() => {
    if (selectedOwner === "ALL") return data.accounts;
    return data.accounts.filter((a) => a.owner.toLowerCase() === selectedOwner.toLowerCase());
  }, [data.accounts, selectedOwner]);

  const accountById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);

  const visibleEvents = showAllEvents ? f.nextEvents : f.nextEvents.slice(0, 5);

  // ---- Biểu đồ đường số dư 90 ngày ----
  const chart = useMemo(() => {
    const points = f.daily;
    if (points.length === 0) return null;
    const values = points.map((p) => p.totalEur);
    const min = Math.min(0, ...values);
    const max = Math.max(...values, 1);
    const width = 640;
    const height = 150;
    const pad = 6;
    const x = (i: number) => pad + (i / Math.max(points.length - 1, 1)) * (width - pad * 2);
    const y = (v: number) => height - pad - ((v - min) / (max - min || 1)) * (height - pad * 2);
    const line = points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(p.totalEur).toFixed(1)}`)
      .join(" ");
    const area = `${line} L ${x(points.length - 1).toFixed(1)} ${height - pad} L ${x(0).toFixed(1)} ${height - pad} Z`;
    const zeroY = y(0);
    const thresholdY = y(data.family.warningThreshold);
    const lowest = points.reduce((acc, p) => (p.totalEur < acc.totalEur ? p : acc), points[0]);
    const milestones = CHART_MILESTONES.map((milestone) => {
      // "7 ngày" theo nghĩa của app: hôm nay + 6 ngày tiếp theo.
      const index = Math.min(Math.max(milestone.days - 1, 0), points.length - 1);
      const point = points[index];
      return {
        ...milestone,
        index,
        date: point.date,
        totalEur: point.totalEur,
        x: x(index),
        y: y(point.totalEur),
      };
    });
    return { line, area, width, height, pad, zeroY, thresholdY, lowest, min, max, x, y, milestones };
  }, [f.daily, data.family.warningThreshold]);

  const activeMilestone =
    chart?.milestones.find((m) => m.label === activeMilestoneLabel) ?? chart?.milestones[0] ?? null;

  const negativeAccount = f.accounts.find((a) => a.deficitDate);
  const lowAccount = f.accounts.find((a) => !a.deficitDate && a.lowDate);
  const visibleAlerts = data.alerts
    .filter((a) => !a.readAt && a.kind !== "DEFICIT" && a.kind !== "LOW_BALANCE")
    .slice(0, 3);

  // Nhà mới chưa có giao dịch nào và chưa có số dư ví: chỉ hiện một thẻ bắt đầu, không bày biểu đồ 0 €.
  const hasWalletBalance = data.accounts.some((a) => a.currentBalance !== 0);
  const isEmptyHouse = data.recentTransactions.length === 0 && f.nextEvents.length === 0 && !hasWalletBalance;
  if (isEmptyHouse) {
    return (
      <div className="mx-auto max-w-xl py-4 sm:py-8">
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
            <PlusCircle className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-zinc-900 dark:text-zinc-50 sm:text-2xl">
            Bắt đầu bằng khoản thu đầu tiên
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Ghi khoản lương hoặc số tiền mặt đang có. Số dư và dự báo 30–90 ngày sẽ tự tính từ giao
            dịch — bạn không phải nhập số dư bằng tay.
          </p>
          {onAddTransaction && (
            <button
              type="button"
              onClick={onAddTransaction}
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-colors hover:bg-blue-700 sm:w-auto"
            >
              <PlusCircle className="h-4 w-4" />
              Thêm giao dịch đầu tiên
            </button>
          )}
          <p className="mt-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Chưa có ví? Vào tab <strong className="text-zinc-700 dark:text-zinc-200">Ví</strong> để tạo
            ví trước, rồi quay lại đây.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. SỐ AN TOÀN ĐỂ CHI */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              An toàn để chi 7 ngày tới
            </div>
            <div className="mt-2 break-words text-4xl font-bold leading-tight tracking-tight text-[var(--foreground)] tabular-nums sm:text-5xl">
              {money(f.safeToSpend.eur)}
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
              {f.safeToSpend.eur > 0
                ? `Chi tối đa ${money(f.safeToSpend.eur)} trong 7 ngày tới thì ${
                    f.bindingAccountName ? `ví ${f.bindingAccountName}` : "mọi ví"
                  } vẫn trên ngưỡng an toàn, sau khi trừ ~${money(f.dailyBurnEur * 7)} chi tiêu thường ngày.`
                : "Tuần này không còn dư địa an toàn. Hãy hoãn khoản chi không thiết yếu hoặc tăng thu."}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${confidence.className}`}
                title={confidence.hint}
              >
                {confidence.text}
              </span>
              <span className="rounded-md bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--muted)]">
                {f.confidence.historyMonths} tháng lịch sử
              </span>
              <span className="rounded-md bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--muted)] tabular-nums">
                Ngưỡng an toàn {money(data.family.warningThreshold)}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">{confidence.hint}</p>

            <details className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-1 text-xs leading-relaxed text-[var(--muted)]">
              <summary className="flex min-h-10 cursor-pointer select-none items-center font-semibold text-[var(--foreground)]">
                Cách tính “an toàn để chi” (7 ngày: {f.definitions?.days7 ?? "hôm nay + 6 ngày"})
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-[var(--surface)] p-3 border border-[var(--border-subtle)]">
                <span>Số dư hiện tại</span>
                <span className="text-right font-mono tabular-nums text-[var(--foreground)]">{money(f.totals.balanceEur)}</span>
                <span>Tiền đã để dành (trừ ra)</span>
                <span className="text-right font-mono tabular-nums text-[var(--foreground)]">−{money(f.totals.reservedEur)}</span>
                <span>Ngưỡng an toàn (trừ ra)</span>
                <span className="text-right font-mono tabular-nums text-[var(--foreground)]">−{money(f.totals.thresholdEur)}</span>
                <span>Thu 30 ngày (gồm hôm nay)</span>
                <span className="text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">+{money(f.totals.income30)}</span>
                {f.totals.todayIncome > 0 && (
                  <>
                    <span className="pl-3 text-[var(--muted)]">… trong đó đã thu hôm nay</span>
                    <span className="text-right font-mono tabular-nums text-[var(--muted)]">+{money(f.totals.todayIncome)}</span>
                  </>
                )}
                <span>Chi 30 ngày (gồm hôm nay)</span>
                <span className="text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">−{money(f.totals.expense30)}</span>
                {f.totals.todayExpense > 0 && (
                  <>
                    <span className="pl-3 text-[var(--muted)]">… trong đó đã chi hôm nay</span>
                    <span className="text-right font-mono tabular-nums text-[var(--muted)]">−{money(f.totals.todayExpense)}</span>
                  </>
                )}
                <span className="pl-3 text-[var(--muted)]">… trong đó chi thường ngày</span>
                <span className="text-right font-mono tabular-nums text-[var(--muted)]">−{money(f.totals.dailyBurn30)}</span>
                <span>Dự kiến cuối 30 ngày</span>
                <span className="text-right font-mono tabular-nums text-[var(--foreground)]">{money(f.totals.end30)}</span>
              </div>
              <ul className="mt-2 space-y-1">
                <li>
                  • Lấy số dư từng ví, trừ tiền đã để dành và ngưỡng an toàn của ví.
                </li>
                <li>
                  • Trừ tiếp các khoản định kỳ đến hạn trong 7 ngày và ~
                  {money(f.totals.dailyBurn30 / 30)} chi tiêu thường ngày mỗi ngày.
                </li>
                <li>
                  • Lấy mức thấp nhất của từng ví trong 7 ngày rồi cộng lại. Ví nào xuống thấp
                  nhất được ghi tên bên trên.
                </li>
                <li>
                  • Dự báo +30 ngày tính từ hôm nay đến hết ngày thứ 30 ({f.definitions?.days30 ??
                    "hôm nay + 29 ngày"}
                  ); +90 ngày là {f.definitions?.days90 ?? "hôm nay + 89 ngày"}.
                </li>
                <li>
                  • Thu/chi 30 ngày gồm cả khoản đã thực hiện hôm nay. Số dư hiện tại đã có các
                  khoản này, nên “Dự kiến cuối 30 ngày” chỉ cộng thêm phần từ mai trở đi.
                </li>
                <li>
                  • Độ tin cậy tăng khi có nhiều tháng lịch sử và ít khoản phải ước lượng.
                </li>
              </ul>
            </details>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-3 self-center">
            <Stat
              label="Dự kiến +30 ngày"
              value={money(f.totals.end30)}
              tone={f.totals.end30 < 0 ? "text-red-400" : "text-emerald-300"}
            />
            <Stat
              label="Dự kiến +90 ngày"
              value={money(f.totals.end90)}
              tone={f.totals.end90 < 0 ? "text-red-400" : "text-emerald-300"}
            />
          </div>
        </div>
      </section>

      {/* 2. CẢNH BÁO */}
      {(negativeAccount || lowAccount || visibleAlerts.length > 0) && (
        <section className="space-y-2">
          {negativeAccount && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/40">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm text-red-900 dark:text-red-200">
                  Ví {negativeAccount.name} sẽ âm tiền
                </p>
                <p className="text-sm leading-relaxed text-red-700 dark:text-red-300">
                  Dự báo âm vào {formatDDMMYYYY(negativeAccount.deficitDate)}, thấp nhất{" "}
                  {money(negativeAccount.minBalanceMinor / 100, negativeAccount.currency)}.
                </p>
              </div>
            </div>
          )}
          {lowAccount && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/40">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm text-amber-900 dark:text-amber-200">
                  Ví {lowAccount.name} xuống dưới ngưỡng an toàn
                </p>
                <p className="text-sm leading-relaxed text-amber-700 dark:text-amber-300">
                  Vào {formatDDMMYYYY(lowAccount.lowDate)}. Cân nhắc dời khoản chi hoặc nạp thêm.
                </p>
              </div>
            </div>
          )}
          {visibleAlerts.map((a) => (
              <div
                key={a.id}
                className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <Bell className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{a.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{a.message}</p>
                </div>
              </div>
            ))}
        </section>
      )}

      {/* 3. BIỂU ĐỒ DÒNG TIỀN */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-zinc-900 dark:text-zinc-50">Dòng tiền 90 ngày tới</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Tổng số dư dự kiến, đã tính các khoản định kỳ và chi tiêu thường ngày. Chấm tròn đánh
              dấu các mốc 7, 15, 30 ngày, 2 và 3 tháng.
            </p>
          </div>
          <div className="hidden items-center gap-3 text-xs text-zinc-500 sm:flex">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-500" /> Số dư
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Ngưỡng an toàn
            </span>
          </div>
        </div>

        {chart ? (
          <div>
            <div className="relative">
              <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="h-40 w-full sm:h-48" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="balanceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line x1="0" y1={chart.zeroY} x2={chart.width} y2={chart.zeroY} stroke="#f87171" strokeWidth="1" strokeDasharray="4 4" />
                <line
                  x1="0"
                  y1={chart.thresholdY}
                  x2={chart.width}
                  y2={chart.thresholdY}
                  stroke="#fbbf24"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                />
                {chart.milestones.map((m) => (
                  <line
                    key={`grid-${m.label}`}
                    x1={m.x}
                    y1={chart.pad}
                    x2={m.x}
                    y2={chart.height - chart.pad}
                    stroke="#94a3b8"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    opacity="0.55"
                  />
                ))}
                <path d={chart.area} fill="url(#balanceFill)" />
                <path d={chart.line} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinejoin="round" />
              </svg>
              {/* Chấm mốc đặt bằng HTML để không bị méo theo tỉ lệ svg; mỗi chấm là nút chạm 44px */}
              <div className="pointer-events-none absolute inset-0">
                {chart.milestones.map((m) => {
                  const selected = activeMilestone?.label === m.label;
                  return (
                    <button
                      key={`dot-${m.label}`}
                      type="button"
                      onClick={() => setActiveMilestoneLabel(m.label)}
                      aria-label={`Mốc ${m.label}, ngày ${formatDDMMYYYY(m.date)}: ${money(m.totalEur)}`}
                      aria-pressed={selected}
                      className="pointer-events-auto absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
                      style={{
                        left: `${(m.x / chart.width) * 100}%`,
                        top: `${(m.y / chart.height) * 100}%`,
                      }}
                    >
                      <span
                        className={`block rounded-full border-2 border-white bg-blue-500 transition-all dark:border-zinc-900 ${
                          selected
                            ? "h-3.5 w-3.5 ring-4 ring-blue-500/30"
                            : "h-2.5 w-2.5 ring-1 ring-blue-500/30"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="relative mt-1 hidden h-4 text-xs font-semibold text-zinc-400 sm:block">
              {chart.milestones.map((m, i) => (
                <span
                  key={`label-${m.label}`}
                  className={`absolute whitespace-nowrap ${
                    i === chart.milestones.length - 1 ? "-translate-x-full" : "-translate-x-1/2"
                  }`}
                  style={{ left: `${(m.x / chart.width) * 100}%` }}
                >
                  {m.label}
                </span>
              ))}
            </div>
            <div className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-zinc-400">
              <span>{formatDDMMYYYY(f.daily[0]?.date)}</span>
              <span>Thấp nhất: {money(chart.lowest.totalEur)}</span>
              <span>{formatDDMMYYYY(f.daily[f.daily.length - 1]?.date)}</span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-500">Chưa có dữ liệu để vẽ dự báo.</p>
        )}

        {chart && (
          <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
              <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Số dư dự kiến tại các mốc
              </h3>
              <span className="text-xs text-zinc-400">
                Gồm hôm nay · 2 tháng = 60 ngày · 3 tháng = 90 ngày
              </span>
            </div>
            {activeMilestone && (
              <p
                aria-live="polite"
                className="mb-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 dark:bg-blue-950/40 dark:text-blue-200"
              >
                Đang xem: {activeMilestone.label} ({formatDDMMYYYY(activeMilestone.date)}) ·{" "}
                {money(activeMilestone.totalEur)}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {chart.milestones.map((m) => {
                const selected = activeMilestone?.label === m.label;
                return (
                  <button
                    key={`card-${m.label}`}
                    type="button"
                    onClick={() => setActiveMilestoneLabel(m.label)}
                    aria-pressed={selected}
                    className={`min-h-11 rounded-2xl border p-3 text-left transition-all ${
                      m.totalEur < 0
                        ? "border-red-200 bg-red-50/60 dark:border-red-900/50 dark:bg-red-950/20"
                        : "border-zinc-200 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-800/40"
                    } ${selected ? "ring-2 ring-blue-500/60" : "hover:border-blue-300 dark:hover:border-blue-700"}`}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-600 dark:text-zinc-300">
                        {m.label}
                      </span>
                      <span className="text-xs text-zinc-400">{formatDDMMYYYY(m.date)}</span>
                    </span>
                    <span
                      className={`mt-1 block break-words text-sm font-black tabular-nums sm:text-base ${
                        m.totalEur < 0
                          ? "text-red-600 dark:text-red-400"
                          : "text-zinc-900 dark:text-zinc-50"
                      }`}
                    >
                      {money(m.totalEur)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <MiniStat
            label="Thu 30 ngày (gồm hôm nay)"
            value={money(f.totals.income30)}
            tone="text-emerald-600 dark:text-emerald-400"
          />
          <MiniStat
            label="Chi 30 ngày (gồm hôm nay)"
            value={money(f.totals.expense30)}
            tone="text-red-600 dark:text-red-400"
          />
          <MiniStat
            label="Ròng 30 ngày (gồm hôm nay)"
            value={money(f.totals.net30)}
            tone={f.totals.net30 >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}
          />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* 4. SỨC KHỎE TỪNG VÍ */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-bold text-zinc-900 dark:text-zinc-50 mb-3 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-zinc-400" /> Từng ví
          </h2>
          <div className="space-y-2">
            {filteredAccounts.length === 0 && (
              <p className="text-sm text-zinc-500">Chưa có ví nào. Thêm ví trong tab Tài khoản.</p>
            )}
            {filteredAccounts.map((account) => {
              const fc = f.accounts.find((a) => a.id === account.id);
              const isBad = Boolean(fc?.deficitDate);
              const isWarn = Boolean(fc && !fc.deficitDate && fc.lowDate);
              return (
                <div
                  key={account.id}
                  className={`rounded-2xl border p-3.5 ${
                    isBad
                      ? "border-red-200 bg-red-50/60 dark:border-red-900/50 dark:bg-red-950/20"
                      : isWarn
                      ? "border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20"
                      : "border-zinc-200 dark:border-zinc-800"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {account.name}
                      </p>
                      <p className="text-xs leading-relaxed text-zinc-500">
                        {account.owner ? `Chủ ví: ${account.owner}` : "Ví chung"} • {account.currency}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-bold tabular-nums sm:text-base">
                      {money(account.currentBalance, account.currency)}
                    </p>
                  </div>
                  {fc && (() => {
                    const div = account.currency === "VND" ? 1 : 100;
                    return (
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs leading-relaxed text-zinc-500">
                        <span>
                          Thấp nhất dự kiến:{" "}
                          <span className={fc.minBalanceMinor < 0 ? "font-semibold text-red-600" : "font-medium"}>
                            {money(fc.minBalanceMinor / div, account.currency)}
                          </span>{" "}
                          ({formatDDMMYYYY(fc.minBalanceDate)})
                        </span>
                        {fc.reservedMinor > 0 && <span>Để dành: {money(fc.reservedMinor / div, account.currency)}</span>}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. KHOẢN SẮP TỚI */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3">
            <h2 className="flex items-center gap-2 font-bold text-zinc-900 dark:text-zinc-50">
              <CalendarClock className="h-4 w-4 text-zinc-400" /> Sắp tới
            </h2>
            {f.nextEvents.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllEvents((v) => !v)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40 sm:min-h-9"
              >
                {showAllEvents ? "Thu gọn" : `Xem tất cả (${f.nextEvents.length})`}
              </button>
            )}
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {visibleEvents.length === 0 && (
              <p className="py-2 text-sm text-zinc-500">Không có khoản nào sắp tới.</p>
            )}
            {visibleEvents.map((event) => {
              const isIncome = event.type.includes("INCOME");
              const isTransfer = event.type === "TRANSFER";
              return (
                <div key={event.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {isTransfer && <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
                        <span className="min-w-0 break-words">{event.label}</span>
                        {event.overdue && (
                          <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            Quá hạn
                          </span>
                        )}
                        {event.certainty === "estimated" && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            ước tính
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                        {formatDDMMYYYY(event.date)}
                        {event.overdue && event.displayDate
                          ? ` • quá hạn từ ${formatDDMMYYYY(event.displayDate)}`
                          : ""}
                        {accountById.get(event.accountId ?? "")?.name
                          ? ` • ${accountById.get(event.accountId ?? "")?.name}`
                          : ""}
                        {event.paidMinor != null && event.totalMinor != null && event.paidMinor > 0
                          ? ` • đã trả ${money(
                              minorToMajor(event.paidMinor, event.currency),
                              event.currency
                            )}/${money(minorToMajor(event.totalMinor, event.currency), event.currency)}`
                          : ""}
                      </p>
                    </div>
                    <p
                      className={`shrink-0 text-right text-base font-bold tabular-nums ${
                        isTransfer
                          ? "text-zinc-500"
                          : isIncome
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {isIncome ? "+" : isTransfer ? "" : "−"}
                      {money(event.amount, event.currency)}
                    </p>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onMarkComplete(event.id, {
                          ...event,
                          title: event.label,
                          expectedDate: event.date,
                        } as unknown as Record<string, unknown>)
                      }
                      className="inline-flex min-h-11 items-center rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 shadow-sm transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-200 dark:hover:border-blue-700 dark:hover:text-blue-300 sm:min-h-9"
                    >
                      Đánh dấu đã xong
                    </button>
                    {onSkipOccurrence && event.scheduledItemId && event.occurrenceDate && (
                      <button
                        type="button"
                        onClick={() => onSkipOccurrence(event.scheduledItemId!, event.occurrenceDate!)}
                        title="Không tính kỳ này vào dự báo (ví dụ tháng này không đóng)"
                        className="inline-flex min-h-11 items-center rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-600 shadow-sm transition-colors hover:border-amber-300 hover:text-amber-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:border-amber-700 dark:hover:text-amber-300 sm:min-h-9"
                      >
                        Bỏ kỳ
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 6. GIAO DỊCH GẦN ĐÂY */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="font-bold text-zinc-900 dark:text-zinc-50 mb-3">Giao dịch gần đây</h2>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {data.recentTransactions.map((tx) => {
            const isOverdue =
              tx.status === "PLANNED" &&
              Boolean(tx.expectedDate) &&
              tx.expectedDate!.slice(0, 10) < data.today;
            return (
            <div key={tx.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  <span className="min-w-0 break-words">{tx.title}</span>
                  {isOverdue && (
                    <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                      Quá hạn
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">
                  {formatDDMMYYYY(tx.actualDate || tx.expectedDate)} • {ownerLabel(tx.payer)}
                  {tx.beneficiary ? ` → ${ownerLabel(tx.beneficiary)}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p
                  className={`text-base font-bold tabular-nums ${
                    tx.type === "INCOME" ? "text-emerald-600" : tx.type === "TRANSFER" ? "text-zinc-500" : "text-red-600"
                  }`}
                >
                  {tx.type === "INCOME" ? "+" : tx.type === "TRANSFER" ? "" : "−"}
                  {money(tx.amount, tx.currency)}
                </p>
                <p className="text-xs text-zinc-400">{tx.status === "COMPLETED" ? "Đã xong" : "Dự kiến"}</p>
              </div>
            </div>
            );
          })}
          {data.recentTransactions.length === 0 && (
            <p className="py-2 text-sm text-zinc-500">Chưa có giao dịch.</p>
          )}
        </div>
      </section>
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string; tone: string }> = ({ label, value, tone }) => (
  <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-3">
    <p className="text-xs uppercase leading-snug tracking-wide text-zinc-400">{label}</p>
    <p className={`mt-1 break-words text-base font-bold tabular-nums sm:text-lg ${tone}`}>{value}</p>
  </div>
);

const MiniStat: React.FC<{ label: string; value: string; tone: string }> = ({ label, value, tone }) => (
  <div className="min-w-0">
    <p className="text-xs uppercase leading-snug tracking-wide text-zinc-400">{label}</p>
    <p className={`break-words text-sm font-bold leading-snug tabular-nums ${tone}`}>{value}</p>
  </div>
);

export default DashboardView;
