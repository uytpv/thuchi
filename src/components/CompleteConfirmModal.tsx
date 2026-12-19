"use client";

import React, { useState, useRef, useEffect } from "react";
import { X, Check, Calendar, TrendingDown, TrendingUp, ArrowRightLeft, AlertTriangle } from "lucide-react";
import {
  getLocalTodayISO,
  isoToDDMMYYYY,
  ddmmyyyyToISO,
} from "@/lib/schedule";
import { evaluateAmountExpression, parseAmountToMinor } from "@/lib/money";
import { AmountInput } from "./AmountInput";
import { useEscapeClose } from "@/lib/use-escape-close";

export interface ConfirmableTransaction {
  id: string;
  title: string;
  type: string;
  amount: number;
  currency: string;
  payer: string;
  beneficiary: string;
  expectedDate?: string;
  notes?: string;
  accountId?: string;
  toAccountId?: string | null;
  toAmountMinor?: number | null;
  toCurrency?: string | null;
  categoryId?: string;
  recurringRuleId?: string;
  scheduledItemId?: string | null;
  occurrenceDate?: string | null;
  totalMinor?: number | null;
  paidMinor?: number | null;
  account?: { id?: string; name: string; currency?: string };
}

interface CompleteConfirmModalProps {
  item: ConfirmableTransaction | null;
  onClose: () => void;
  onConfirm: (
    item: ConfirmableTransaction,
    actualDateIso: string,
    payment?: { amount: number; deferredDate?: string }
  ) => Promise<void>;
}

export const CompleteConfirmModal: React.FC<CompleteConfirmModalProps> = ({
  item,
  onClose,
  onConfirm,
}) => {
  const [actualDateIso, setActualDateIso] = useState(() => getLocalTodayISO());
  const [dateDisplay, setDateDisplay] = useState(() =>
    isoToDDMMYYYY(getLocalTodayISO())
  );
  const [payAmount, setPayAmount] = useState("");
  const [deferDisplay, setDeferDisplay] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (item) {
      const today = getLocalTodayISO();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt lại ngày khi mở hộp thoại cho giao dịch mới
      setActualDateIso(today);
      setDateDisplay(isoToDDMMYYYY(today));
      setPayAmount(String(item.amount));
      setDeferDisplay(
        !item.scheduledItemId
          ? isoToDDMMYYYY((item.expectedDate || today).slice(0, 10))
          : ""
      );
      setError("");
    }
  }, [item]);

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(Boolean(item), onClose, loading);

  if (!item) return null;

  // Sự kiện dự báo của giao dịch dự kiến có kiểu PLANNED_INCOME/PLANNED_EXPENSE;
  // quy về INCOME/EXPENSE để nhãn, dấu tiền và chiều cộng/trừ luôn đúng.
  const normalizedType =
    item.type === "PLANNED_EXPENSE"
      ? "EXPENSE"
      : item.type === "PLANNED_INCOME"
      ? "INCOME"
      : item.type;
  const isExpense = normalizedType === "EXPENSE";
  const isTransfer = normalizedType === "TRANSFER";
  const isScheduled = Boolean(item.scheduledItemId);
  const digits = item.currency === "VND" ? 0 : 2;
  const totalAmount =
    item.totalMinor != null ? item.totalMinor / 10 ** digits : item.amount;
  const alreadyPaid =
    item.paidMinor != null ? item.paidMinor / 10 ** digits : Math.max(0, totalAmount - item.amount);
  const payValue = evaluateAmountExpression(payAmount) ?? NaN;
  const payMinor = parseAmountToMinor(payAmount, item.currency);
  const itemMinor = Math.round(item.amount * 10 ** digits);
  const isPartial = payMinor !== null && payMinor > 0 && payMinor < itemMinor;

  const formatAmount = (amount: number, currency: string = "EUR") => {
    if (currency === "VND") {
      return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
      }).format(amount);
    }
    return new Intl.NumberFormat("fi-FI", {
      style: "currency",
      currency: "EUR",
    }).format(amount);
  };

  const handleDateChange = (iso: string) => {
    if (!iso) return;
    setActualDateIso(iso);
    setDateDisplay(isoToDDMMYYYY(iso));
  };

  const handleDateTextChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d/]/g, "").slice(0, 10);
    setDateDisplay(cleaned);
    const iso = ddmmyyyyToISO(cleaned);
    if (iso) {
      setActualDateIso(iso);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const validIso = ddmmyyyyToISO(dateDisplay) || actualDateIso;
    if (!validIso) {
      setError("Vui lòng nhập ngày thực hiện hợp lệ theo định dạng dd/mm/yyyy");
      return;
    }

    if (payMinor === null || !Number.isFinite(payValue) || payValue <= 0) {
      setError(
        isTransfer
          ? "Số tiền chuyển không hợp lệ"
          : isExpense
          ? "Số tiền đã chi không hợp lệ"
          : "Số tiền đã thu không hợp lệ"
      );
      return;
    }
    if (payMinor > itemMinor) {
      setError(`Số tiền vượt quá phần còn lại (${formatAmount(item.amount, item.currency)})`);
      return;
    }
    let deferredDate: string | undefined;
    if (isPartial && deferDisplay.trim()) {
      const iso = ddmmyyyyToISO(deferDisplay);
      if (!iso) {
        setError("Ngày hẹn trả không hợp lệ theo định dạng dd/mm/yyyy");
        return;
      }
      deferredDate = iso;
    }
    const payment = { amount: payValue, deferredDate };

    setLoading(true);
    try {
      await onConfirm(item, validIso, payment);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Không ghi nhận được giao dịch, vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={loading ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận giao dịch"
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isTransfer
                  ? "bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
                  : isExpense
                  ? "bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                  : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
              }`}
            >
              {isTransfer ? (
                <ArrowRightLeft className="h-5 w-5" />
              ) : isExpense ? (
                <TrendingDown className="h-5 w-5" />
              ) : (
                <TrendingUp className="h-5 w-5" />
              )}
            </div>
            <h2 className="truncate text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
              {isTransfer
                ? "Xác nhận chuyển tiền"
                : isExpense
                ? "Xác nhận đã chi"
                : "Xác nhận đã thu"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Đóng"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5"
        >
          <div className="space-y-1.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/60">
            <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {item.title}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-500 dark:text-zinc-400">
              <span>
                {item.account?.name
                  ? `Tài khoản: ${item.account.name}`
                  : "Chưa gắn tài khoản"}
              </span>
              <span
                className={`text-base font-black ${
                  isTransfer
                    ? "text-blue-600 dark:text-blue-400"
                    : isExpense
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {isTransfer ? "" : isExpense ? "-" : "+"}
                {formatAmount(item.amount, item.currency)}
              </span>
            </div>
            {isScheduled && (
              <p className="pt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Tổng kỳ: {formatAmount(totalAmount, item.currency)}
                {alreadyPaid > 0
                  ? ` • đã trả ${formatAmount(alreadyPaid, item.currency)} • còn lại ${formatAmount(
                      item.amount,
                      item.currency
                    )}`
                  : " • chưa trả"}
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                {isTransfer
                  ? `Số tiền chuyển lần này (${item.currency}) *`
                  : isExpense
                  ? `Số tiền đã chi lần này (${item.currency}) *`
                  : `Số tiền đã thu lần này (${item.currency}) *`}
              </label>
              <AmountInput
                required
                value={payAmount}
                onChange={setPayAmount}
                currency={item.currency}
                placeholder="200 hoặc 100+100"
                inputClassName="w-full min-h-11 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
              />
              {isPartial && Number.isFinite(payValue) && (
                <p className="mt-1.5 text-xs leading-relaxed text-amber-700 dark:text-amber-400">
                  {isScheduled
                    ? `Còn lại ${formatAmount(item.amount - payValue, item.currency)} sẽ vẫn nằm trong dự báo.`
                    : `Còn lại ${formatAmount(item.amount - payValue, item.currency)} sẽ giữ ở trạng thái Dự kiến ("${item.title.endsWith(" (Còn lại)") ? item.title : `${item.title} (Còn lại)`}").`}
                </p>
              )}
            </div>

            {isPartial && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  {isScheduled
                    ? "Hẹn trả phần còn lại (dd/mm/yyyy, không bắt buộc)"
                    : "Ngày dự kiến phần còn lại (dd/mm/yyyy)"}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="vd: 05/12/2026"
                  value={deferDisplay}
                  onChange={(e) =>
                    setDeferDisplay(e.target.value.replace(/[^\d/]/g, "").slice(0, 10))
                  }
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
                />
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {isScheduled
                    ? "Dự báo sẽ dời phần còn lại sang ngày này. Bỏ trống nếu chưa biết."
                    : "Ngày dự kiến thu/chi cho khoản còn lại."}
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Ngày thực hiện thực tế (dd/mm/yyyy) *
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="dd/mm/yyyy"
                value={dateDisplay}
                onChange={(e) => handleDateTextChange(e.target.value)}
                onBlur={() => {
                  if (!ddmmyyyyToISO(dateDisplay)) {
                    setDateDisplay(isoToDDMMYYYY(actualDateIso));
                  }
                }}
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-4 pr-12 text-base font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const el = pickerRef.current;
                  if (el) {
                    if (typeof el.showPicker === "function") {
                      el.showPicker();
                    } else {
                      el.click();
                    }
                  }
                }}
                title="Chọn trên lịch"
                aria-label="Chọn ngày trên lịch"
                className="absolute right-1 flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 hover:text-emerald-600 dark:text-zinc-400"
              >
                <Calendar className="h-5 w-5" />
              </button>
              <input
                ref={pickerRef}
                type="date"
                value={actualDateIso}
                onChange={(e) => handleDateChange(e.target.value)}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {item.account?.name
                ? `Sau khi xác nhận, số tiền sẽ được ${
                    isTransfer ? "chuyển khỏi" : isExpense ? "trừ khỏi" : "cộng vào"
                  } ví ${item.account.name}.`
                : "Giao dịch sẽ chuyển sang trạng thái Đã thực hiện."}
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="min-h-12 flex-1 rounded-xl bg-zinc-100 py-2.5 text-base font-semibold text-zinc-700 transition-all hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 sm:min-h-11 sm:text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-base font-bold text-white shadow-md shadow-emerald-500/20 transition-all hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 sm:min-h-11 sm:text-sm"
            >
              <Check className="h-4 w-4" />
              <span>
                {loading
                  ? "Đang xử lý..."
                  : isTransfer
                  ? "Xác nhận chuyển"
                  : isExpense
                  ? "Xác nhận đã chi"
                  : "Xác nhận đã thu"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
