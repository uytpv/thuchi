"use client";

import React, { useState } from "react";
import {
  Calendar,
  PlusCircle,
  TrendingDown,
  TrendingUp,
  Clock,
  Archive,
  X,
  Check,
  ChevronDown,
  AlertTriangle,
} from "lucide-react";
import { FamilyMember } from "./LoginModal";
import { AmountInput } from "./AmountInput";
import { ConfirmDialog } from "./ConfirmDialog";
import { generateOccurrences, horizonDaysForCount, isoToDDMMYYYY } from "@/lib/schedule";
import { addDaysISO } from "@/lib/dates";

interface Account {
  id: string;
  name: string;
  currency: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
}

interface RecurringRule {
  id: string;
  title: string;
  type: string;
  amount: number;
  currency: string;
  payer: string;
  payerName?: string;
  beneficiary: string;
  frequency: string;
  dueDay?: number;
  secondDueDay?: number;
  notes?: string;
  active: boolean;
  account?: Account;
  recurrence?: string;
  startDate?: string;
  endType?: string;
  endDate?: string | null;
  endCount?: number | null;
  daysOfMonth?: number[];
  dayOfWeek?: number | null;
  monthOfYear?: number | null;
  shiftToBusinessDay?: boolean;
  skipDates?: string[];
}

const ACCOUNT_ERROR = "Vui lòng chọn ví";

function recurrenceFromRule(r: RecurringRule): string {
  if (r.recurrence) return r.recurrence;
  switch (r.frequency) {
    case "ONE_TIME":
      return "NONE";
    case "TWICE_MONTHLY":
      return "MULTI_DAY_MONTHLY";
    case "WEEKLY":
      return "WEEKLY";
    case "BIWEEKLY":
      return "BIWEEKLY";
    case "QUARTERLY":
      return "QUARTERLY";
    case "YEARLY":
      return "YEARLY";
    default:
      return "MONTHLY";
  }
}

/** Mô tả kỳ cuối cho khoản trả góp / khoản có ngày kết thúc. */
function scheduleEndText(r: RecurringRule): string | null {
  if (r.endType === "UNTIL_DATE" && r.endDate) {
    return `kết thúc ${isoToDDMMYYYY(r.endDate)}`;
  }
  if (r.endType === "COUNT" && r.endCount && r.startDate) {
    const recurrence = recurrenceFromRule(r);
    const occurrences = generateOccurrences(
      {
        recurrence,
        startDate: r.startDate,
        dayOfWeek: r.dayOfWeek,
        daysOfMonth:
          r.daysOfMonth && r.daysOfMonth.length > 0 ? r.daysOfMonth : r.dueDay ? [r.dueDay] : undefined,
        monthOfYear: r.monthOfYear,
        endType: "COUNT",
        endCount: r.endCount,
        skipDates: r.skipDates,
        shiftToBusinessDay: Boolean(r.shiftToBusinessDay),
      },
      r.startDate,
      addDaysISO(r.startDate, horizonDaysForCount(recurrence, r.endCount))
    );
    const last = occurrences[occurrences.length - 1]?.date;
    return `${r.endCount} kỳ${last ? ` · kỳ cuối ${isoToDDMMYYYY(last)}` : ""}`;
  }
  return null;
}

interface RecurringViewProps {
  rules: RecurringRule[];
  accounts: Account[];
  categories: Category[];
  members: FamilyMember[];
  selectedOwner: string;
  onRefresh: () => void;
  onDeleteRule?: (id: string, title: string) => Promise<void>;
}

export const RecurringView: React.FC<RecurringViewProps> = ({
  rules,
  accounts,
  members,
  selectedOwner,
  onRefresh,
  onDeleteRule,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);

  // Chỉ 4 trường chính hiện sẵn; phần còn lại nằm trong "Tuỳ chọn khác".
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<"MONTHLY" | "TWICE_MONTHLY" | "WEEKLY">("MONTHLY");
  const [dueDay, setDueDay] = useState(() => String(new Date().getDate()));
  const [secondDueDay, setSecondDueDay] = useState("20");
  const [payer, setPayer] = useState(
    selectedOwner !== "ALL" ? selectedOwner : members[0]?.username || ""
  );
  const [beneficiary, setBeneficiary] = useState("chung");
  const [accountId, setAccountId] = useState("");
  const [notes, setNotes] = useState("");
  const [showOptions, setShowOptions] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RecurringRule | null>(null);

  const formatCurrency = (value: number, currency: string = "EUR") => {
    const isVnd = currency === "VND";
    return new Intl.NumberFormat(isVnd ? "vi-VN" : "fi-FI", {
      style: "currency",
      currency: isVnd ? "VND" : "EUR",
      maximumFractionDigits: isVnd ? 0 : 2,
    }).format(value);
  };

  const resetDraft = () => {
    setTitle("");
    setType("EXPENSE");
    setAmount("");
    setFrequency("MONTHLY");
    setDueDay(String(new Date().getDate()));
    setSecondDueDay("20");
    setPayer(selectedOwner !== "ALL" ? selectedOwner : members[0]?.username || "");
    setBeneficiary("chung");
    setAccountId("");
    setNotes("");
    setShowOptions(false);
    setError("");
  };

  const closeForm = () => {
    if (loading) return;
    resetDraft();
    setShowAddForm(false);
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!title.trim() || !amount.trim()) {
      setError("Vui lòng nhập tên khoản và số tiền");
      return;
    }
    if (!accountId) {
      setError(ACCOUNT_ERROR);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          type,
          amount,
          currency: "EUR",
          frequency,
          dueDay: parseInt(dueDay, 10),
          secondDueDay: frequency === "TWICE_MONTHLY" ? parseInt(secondDueDay, 10) : undefined,
          payer,
          beneficiary,
          accountId,
          notes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        resetDraft();
        setShowAddForm(false);
        onRefresh();
      } else {
        setError(data.error || "Có lỗi xảy ra khi lưu khoản định kỳ");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (r: RecurringRule) => {
    setError("");
    setPendingDelete(r);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const r = pendingDelete;
    if (onDeleteRule) {
      await onDeleteRule(r.id, r.title);
    } else {
      let res: Response;
      try {
        res = await fetch(`/api/recurring/${r.id}`, { method: "DELETE" });
      } catch {
        throw new Error("Không kết nối được máy chủ, vui lòng thử lại.");
      }
      let data: { success?: boolean; error?: string };
      try {
        data = await res.json();
      } catch {
        throw new Error("Máy chủ trả về dữ liệu không hợp lệ, vui lòng thử lại.");
      }
      if (!data.success) {
        throw new Error(data.error || "Có lỗi xảy ra khi lưu trữ khoản định kỳ");
      }
      onRefresh();
    }
  };

  const filteredRules = rules.filter((r) => {
    if (selectedOwner === "ALL") return true;
    const target = selectedOwner.toLowerCase();
    return r.payer.toLowerCase() === target || r.beneficiary.toLowerCase() === target;
  });

  return (
    <div className="space-y-6">
      {/* Tiêu đề & Nút thêm */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-900 dark:text-zinc-50 sm:text-xl">
            <Calendar className="h-5 w-5 text-blue-600" />
            Các khoản thu chi định kỳ ({rules.length})
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Lương, tiền nhà, tiền điện… để app tự tính vào dự báo 30–90 ngày.
          </p>
        </div>

        <button
          onClick={() => (showAddForm ? closeForm() : setShowAddForm(true))}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-95"
        >
          <PlusCircle className="h-4 w-4" />
          {showAddForm ? "Đóng form" : "Thêm khoản định kỳ"}
        </button>
      </div>

      {error && !showAddForm && (
        <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {/* Form thêm khoản định kỳ: mặc định là chi 1 lần/tháng, các lựa chọn khác giấu bớt */}
      {showAddForm && (
        <form
          onSubmit={handleAddRule}
          className="animate-fadeIn space-y-4 rounded-3xl border-2 border-blue-500/30 bg-white p-5 shadow-lg dark:bg-zinc-900 sm:p-6"
        >
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800">
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
              <Calendar className="h-4 w-4 text-blue-600" />
              Khoản định kỳ mới
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Đóng form"
              className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-800 sm:max-w-sm">
            <button
              type="button"
              onClick={() => setType("EXPENSE")}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all ${
                type === "EXPENSE"
                  ? "bg-red-600 text-white shadow-md shadow-red-500/20"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <TrendingDown className="h-4 w-4" /> Khoản chi
            </button>
            <button
              type="button"
              onClick={() => setType("INCOME")}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all ${
                type === "INCOME"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <TrendingUp className="h-4 w-4" /> Khoản thu
            </button>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Tên khoản
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === "INCOME" ? "VD: Lương công ty, Wolt…" : "VD: Tiền nhà, tiền điện, mặt bằng…"
              }
              className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Số tiền mỗi kỳ (€)
              </label>
              <AmountInput
                required
                value={amount}
                onChange={setAmount}
                currency="EUR"
                placeholder="1014 hoặc 1000+14"
                inputClassName="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-lg font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                {type === "INCOME" ? "Ngày nhận hàng tháng" : "Ngày trả hàng tháng"}
              </label>
              <input
                type="number"
                min={1}
                max={31}
                required
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-base font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Ngày 1–31. Tháng thiếu ngày sẽ dùng ngày cuối tháng.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Ví <span className="text-red-500">*</span>
            </label>
            <select
              value={accountId}
              onChange={(e) => {
                setAccountId(e.target.value);
                if (error === ACCOUNT_ERROR) setError("");
              }}
              required
              aria-required="true"
              aria-invalid={error === ACCOUNT_ERROR}
              onInvalid={(e) => {
                e.preventDefault();
                setError(ACCOUNT_ERROR);
              }}
              className={`w-full rounded-2xl border bg-zinc-50 px-4 py-3 text-base font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-zinc-50 ${
                error === ACCOUNT_ERROR
                  ? "border-red-400 dark:border-red-700"
                  : "border-zinc-200 dark:border-zinc-700"
              }`}
            >
              <option value="" disabled>
                {accounts.length === 0 ? "Chưa có ví" : "— Chọn ví —"}
              </option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
            {error === ACCOUNT_ERROR && (
              <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">{ACCOUNT_ERROR}</p>
            )}
          </div>

          <details
            open={showOptions}
            onToggle={(e) => setShowOptions((e.target as HTMLDetailsElement).open)}
            className="rounded-2xl border border-zinc-200 bg-zinc-50/60 dark:border-zinc-700 dark:bg-zinc-800/30"
          >
            <summary className="flex min-h-11 cursor-pointer select-none items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              <span>Tuỳ chọn khác</span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="space-y-3 border-t border-zinc-200 px-3.5 py-3 dark:border-zinc-700">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    Chu kỳ lặp lại
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as typeof frequency)}
                    className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-medium outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 sm:text-sm"
                  >
                    <option value="MONTHLY">Mỗi tháng 1 lần</option>
                    <option value="TWICE_MONTHLY">Mỗi tháng 2 lần</option>
                    <option value="WEEKLY">Mỗi tuần 1 lần</option>
                  </select>
                </div>

                {frequency === "TWICE_MONTHLY" && (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                      Ngày thứ hai trong tháng
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={secondDueDay}
                      onChange={(e) => setSecondDueDay(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 sm:text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    {type === "INCOME" ? "Ai nhận tiền?" : "Ai phụ trách chi?"}
                  </label>
                  <select
                    value={payer}
                    onChange={(e) => setPayer(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-medium outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 sm:text-sm"
                  >
                    <option value="chung">🏠 Gia đình chung</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.username}>
                        {m.avatar} {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    Dành cho ai?
                  </label>
                  <select
                    value={beneficiary}
                    onChange={(e) => setBeneficiary(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-medium outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 sm:text-sm"
                  >
                    <option value="chung">🏠 Gia đình chung</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.username}>
                        {m.avatar} {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="VD: Lương nhận 2 kỳ mỗi tháng…"
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 sm:text-sm"
                />
              </div>
            </div>
          </details>

          {error && error !== ACCOUNT_ERROR && (
            <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? (
              "Đang lưu..."
            ) : (
              <>
                <Check className="h-4 w-4" /> Lưu khoản định kỳ
              </>
            )}
          </button>
        </form>
      )}

      {/* Danh sách các quy tắc định kỳ */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredRules.map((r) => {
          const isExpense = r.type === "EXPENSE";
          const payerMember = members.find(
            (m) => m.username.toLowerCase() === r.payer.toLowerCase()
          );

          let scheduleText = `Hàng tháng ngày ${r.dueDay}`;
          if (r.frequency === "TWICE_MONTHLY") {
            scheduleText = `Ngày ${r.dueDay} & ngày ${r.secondDueDay || 20} hàng tháng`;
          } else if (r.frequency === "WEEKLY") {
            scheduleText = "Hàng tuần";
          } else if (r.frequency === "BIWEEKLY") {
            scheduleText = "2 tuần một lần";
          } else if (r.frequency === "QUARTERLY") {
            scheduleText = `Hàng quý ngày ${r.dueDay}`;
          } else if (r.frequency === "YEARLY") {
            scheduleText = `Hàng năm ngày ${r.dueDay}`;
          }
          const endText = scheduleEndText(r);

          return (
            <div
              key={r.id}
              className={`group relative space-y-3 rounded-3xl border p-5 shadow-sm ${
                r.active
                  ? "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                  : "border-amber-200 bg-amber-50/30 dark:border-amber-900/50 dark:bg-amber-950/10"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      isExpense
                        ? "bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                        : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
                    }`}
                  >
                    {isExpense ? (
                      <TrendingDown className="h-5 w-5" />
                    ) : (
                      <TrendingUp className="h-5 w-5" />
                    )}
                  </div>

                  <div>
                    <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-50">
                      {r.title}
                      {!r.active && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          Tạm dừng · không tính dự báo
                        </span>
                      )}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                      <span className="flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                        <Clock className="h-3.5 w-3.5" /> {scheduleText}
                      </span>
                      <span>• {r.account?.name || "Tài khoản"}</span>
                      {endText && <span>• {endText}</span>}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className={`text-base font-black sm:text-lg ${
                      isExpense
                        ? "text-red-600 dark:text-red-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {isExpense ? "-" : "+"}
                    {formatCurrency(r.amount, r.currency)}
                  </span>
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {payerMember
                      ? `${payerMember.avatar} ${payerMember.name}`
                      : r.payerName
                        ? `${r.payerName} (đã lưu trữ)`
                        : r.payer}
                  </div>
                </div>
              </div>

              {r.notes && (
                <p className="rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-400">
                  {r.notes}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleDelete(r)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                >
                  <Archive className="h-4 w-4" />
                  Lưu trữ
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredRules.length === 0 && (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          Chưa có khoản định kỳ nào. Thêm tiền nhà hoặc lương để dự báo chính xác hơn.
        </p>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Lưu trữ khoản định kỳ "${pendingDelete?.title ?? ""}"?`}
        description="Các kỳ dự kiến trong tương lai sẽ không còn trong dự báo. Các kỳ đã ghi nhận vẫn giữ nguyên trong lịch sử."
        confirmLabel="Lưu trữ"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
};
