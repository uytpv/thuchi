"use client";

import React, { useState } from "react";
import { AlertTriangle, Archive, X } from "lucide-react";
import { useEscapeClose } from "@/lib/use-escape-close";

export interface ArchivableTransaction {
  id: string;
  title: string;
  type: string;
  amount: number;
  currency: string;
}

interface ArchiveTransactionModalProps {
  transaction: ArchivableTransaction | null;
  onClose: () => void;
  onConfirm: (transaction: ArchivableTransaction) => Promise<void>;
}

/**
 * Hộp xác nhận lưu trữ giao dịch trong app.
 * Đóng được bằng ×, Esc hoặc bấm ra ngoài; không đóng khi đang lưu.
 */
export const ArchiveTransactionModal: React.FC<ArchiveTransactionModalProps> = ({
  transaction,
  onClose,
  onConfirm,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEscapeClose(Boolean(transaction), onClose, loading);

  if (!transaction) return null;

  const isExpense = transaction.type === "EXPENSE";

  const formatCurrency = (amount: number, currency: string) => {
    if (currency === "VND") {
      return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
    }
    return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(amount);
  };

  const handleConfirm = async () => {
    setError("");
    setLoading(true);
    try {
      await onConfirm(transaction);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu trữ được giao dịch");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => {
        if (!loading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Lưu trữ giao dịch"
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <Archive className="h-5 w-5" />
            </div>
            <h2 className="truncate text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
              Lưu trữ giao dịch?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Đóng"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/60">
            <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">{transaction.title}</p>
            <p
              className={`mt-1 text-base font-black ${
                isExpense
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {isExpense ? "-" : "+"}
              {formatCurrency(transaction.amount, transaction.currency)}
            </p>
          </div>

          <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            Giao dịch sẽ biến mất khỏi sổ và dự báo ngay, nhưng{" "}
            <strong className="text-zinc-800 dark:text-zinc-100">không bị xoá vĩnh viễn</strong>.
            Lịch sử chỉnh sửa vẫn được giữ lại.
          </p>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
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
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-600 py-2.5 text-base font-bold text-white shadow-md shadow-amber-500/20 transition-all hover:bg-amber-700 active:scale-[0.99] disabled:opacity-60 sm:min-h-11 sm:text-sm"
            >
              <Archive className="h-4 w-4" />
              {loading ? "Đang lưu trữ..." : "Lưu trữ giao dịch"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
