"use client";

import React, { useState, useRef, useEffect } from "react";
import { X, Check, Calendar, TrendingDown, TrendingUp } from "lucide-react";
import {
  getLocalTodayISO,
  isoToDDMMYYYY,
  ddmmyyyyToISO,
} from "@/lib/schedule";
import { evaluateAmountExpression, formatMoney, isAmountExpression, parseAmountToMinor } from "@/lib/money";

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
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (item) {
      const today = getLocalTodayISO();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt lại ngày khi mở hộp thoại cho giao dịch mới
      setActualDateIso(today);
      setDateDisplay(isoToDDMMYYYY(today));
      setPayAmount(String(item.amount));
      setDeferDisplay("");
    }
  }, [item]);

  if (!item) return null;

  const isExpense = item.type === "EXPENSE";
  const isScheduled = Boolean(item.scheduledItemId);
  const digits = item.currency === "VND" ? 0 : 2;
  const totalAmount =
    item.totalMinor != null ? item.totalMinor / 10 ** digits : item.amount;
  const alreadyPaid =
    item.paidMinor != null ? item.paidMinor / 10 ** digits : Math.max(0, totalAmount - item.amount);
  const payValue = evaluateAmountExpression(payAmount) ?? NaN;
  const isPartial = isScheduled && Number.isFinite(payValue) && payValue > 0 && payValue < item.amount - 0.005;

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
    const validIso = ddmmyyyyToISO(dateDisplay) || actualDateIso;
    if (!validIso) {
      alert("Vui lòng nhập ngày thực hiện hợp lệ theo định dạng dd/mm/yyyy");
      return;
    }

    let payment: { amount: number; deferredDate?: string } | undefined;
    if (isScheduled) {
      if (!Number.isFinite(payValue) || payValue <= 0) {
        alert("Số tiền trả lần này không hợp lệ");
        return;
      }
      if (payValue > item.amount + 0.005) {
        alert(`Số tiền vượt quá phần còn lại (${formatAmount(item.amount, item.currency)})`);
        return;
      }
      let deferredDate: string | undefined;
      if (isPartial && deferDisplay.trim()) {
        const iso = ddmmyyyyToISO(deferDisplay);
        if (!iso) {
          alert("Ngày hẹn trả không hợp lệ theo định dạng dd/mm/yyyy");
          return;
        }
        deferredDate = iso;
      }
      payment = { amount: payValue, deferredDate };
    }

    setLoading(true);
    try {
      await onConfirm(item, validIso, payment);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl w-full max-w-md shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                isExpense
                  ? "bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                  : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
              }`}
            >
              {isExpense ? (
                <TrendingDown className="w-4 h-4" />
              ) : (
                <TrendingUp className="w-4 h-4" />
              )}
            </div>
            <h2 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
              {isExpense ? "Xác nhận đã chi" : "Xác nhận đã thu"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-1">
            <div className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
              {item.title}
            </div>
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                {item.account?.name
                  ? `Tài khoản: ${item.account.name}`
                  : "Chưa gắn tài khoản"}
              </span>
              <span
                className={`font-black text-sm ${
                  isExpense
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {isExpense ? "-" : "+"}
                {formatAmount(item.amount, item.currency)}
              </span>
            </div>
            {isScheduled && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-0.5">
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

          {isScheduled && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Số tiền trả lần này ({item.currency}) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={payAmount}
                  onChange={(e) =>
                    setPayAmount(e.target.value.replace(/[^\d.,+\-*/()×÷\s]/g, ""))
                  }
                  placeholder="200 hoặc 100+100"
                  className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                {isAmountExpression(payAmount) &&
                  (() => {
                    const minor = parseAmountToMinor(payAmount, item.currency);
                    return minor !== null ? (
                      <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mt-1">
                        = {formatMoney(minor, item.currency)}
                      </p>
                    ) : (
                      <p className="text-[11px] font-semibold text-red-500 mt-1">
                        Phép tính chưa hợp lệ
                      </p>
                    );
                  })()}
                {isPartial && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
                    Còn lại {formatAmount(item.amount - payValue, item.currency)} sẽ vẫn nằm trong dự báo.
                  </p>
                )}
              </div>

              {isPartial && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Hẹn trả phần còn lại (dd/mm/yyyy, không bắt buộc)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="vd: 05/12/2026"
                    value={deferDisplay}
                    onChange={(e) =>
                      setDeferDisplay(e.target.value.replace(/[^\d/]/g, "").slice(0, 10))
                    }
                    className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
                    Dự báo sẽ dời phần còn lại sang ngày này. Bỏ trống nếu chưa biết.
                  </p>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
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
                className="w-full px-4 py-2.5 pr-10 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-emerald-500 outline-none"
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
                className="absolute right-2.5 p-1 text-zinc-500 hover:text-emerald-600 dark:text-zinc-400 rounded-lg"
              >
                <Calendar className="w-4 h-4" />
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
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
              {item.account?.name
                ? `Sau khi xác nhận, số tiền sẽ được ${
                    isExpense ? "trừ khỏi" : "cộng vào"
                  } ví ${item.account.name}.`
                : "Giao dịch sẽ chuyển sang trạng thái Đã thực hiện."}
            </p>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-xl text-sm font-semibold transition-all"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-xl text-sm font-bold shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>
                {loading
                  ? "Đang xử lý..."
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
