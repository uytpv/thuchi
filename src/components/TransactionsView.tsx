"use client";

import React, { useState, useMemo } from "react";
import { formatDateDDMMYYYY, getLocalTodayISO } from "@/lib/schedule";
import { formatMoney, parseAmountToMinor } from "@/lib/money";
import {
  TrendingUp,
  TrendingDown,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Search,
  ChevronDown,
  ChevronUp,
  Pencil,
  Archive,
  Receipt,
  ShoppingBasket,
} from "lucide-react";
import { ProductsView } from "./ProductsView";

interface Account {
  id: string;
  name: string;
  currency: string;
}

interface TransactionReceiptSummary {
  id: string;
  itemCount: number;
  totalMinor: number;
  total: number;
  currency: string;
}

interface Transaction {
  id: string;
  title: string;
  type: string;
  amount: number;
  amountMinor?: number;
  currency: string;
  amountInEur: number;
  payer: string;
  beneficiary: string;
  expectedDate?: string;
  actualDate?: string;
  createdAt?: string;
  status: string;
  notes?: string;
  iban?: string;
  viite?: string;
  account?: Account;
  toAccountId?: string | null;
  toAmount?: number | null;
  categoryId?: string | null;
  scheduledItemId?: string | null;
  occurrenceDate?: string | null;
  receipt?: TransactionReceiptSummary | null;
}

interface TransactionsViewProps {
  transactions: Transaction[];
  selectedOwner: string;
  onMarkComplete: (id: string, item?: Transaction) => Promise<void>;
  onArchiveTransaction: (tx: Transaction) => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenReceipt: (tx: Transaction) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  selectedOwner,
  onMarkComplete,
  onArchiveTransaction,
  onEditTransaction,
  onOpenReceipt,
}) => {
  const [subTab, setSubTab] = useState<"ledger" | "products">("ledger");
  const [filterType, setFilterType] = useState<"ALL" | "INCOME" | "EXPENSE">("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "PLANNED" | "COMPLETED">("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [plannedCollapsed, setPlannedCollapsed] = useState(false);
  const [completedCollapsed, setCompletedCollapsed] = useState(false);

  const formatCurrency = (amount: number, currency: string = "EUR") => {
    if (currency === "VND") {
      return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
    }
    return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(amount);
  };

  const formatOwnerLabel = (val?: string) => {
    const lower = (val ?? "").toLowerCase();
    if (!lower || lower === "chung" || lower === "gia_dinh_chung") return "Gia đình";
    if (lower === "uy") return "Uy";
    if (lower === "hue") return "Huệ";
    if (lower === "quan") return "Quán";
    return val as string;
  };

  const baseFiltered = useMemo(() => {
    return transactions.filter((t) => {
      if (selectedOwner !== "ALL") {
        const ownerLower = selectedOwner.toLowerCase();
        if (
          t.payer.toLowerCase() !== ownerLower &&
          t.beneficiary.toLowerCase() !== ownerLower
        ) {
          return false;
        }
      }
      if (filterType !== "ALL" && t.type !== filterType) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(term);
        const matchNotes = t.notes ? t.notes.toLowerCase().includes(term) : false;
        const matchAccount = t.account ? t.account.name.toLowerCase().includes(term) : false;
        if (!matchTitle && !matchNotes && !matchAccount) return false;
      }
      return true;
    });
  }, [transactions, selectedOwner, filterType, searchTerm]);

  // Chưa thực hiện (PLANNED): sắp xếp từ gần nhất đến xa nhất (tăng dần theo expectedDate)
  const plannedList = useMemo(() => {
    return baseFiltered
      .filter((t) => t.status !== "COMPLETED")
      .sort((a, b) => {
        const ta = a.expectedDate ? new Date(a.expectedDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.expectedDate ? new Date(b.expectedDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
  }, [baseFiltered]);

  // Đã thực hiện (COMPLETED): sắp xếp mới nhất trên cùng (giảm dần theo actualDate / createdAt)
  const completedList = useMemo(() => {
    return baseFiltered
      .filter((t) => t.status === "COMPLETED")
      .sort((a, b) => {
        const ta = new Date(a.actualDate || a.createdAt || a.expectedDate || 0).getTime();
        const tb = new Date(b.actualDate || b.createdAt || b.expectedDate || 0).getTime();
        return tb - ta;
      });
  }, [baseFiltered]);

  const sumEur = (list: Transaction[], txType: "INCOME" | "EXPENSE") =>
    list
      .filter((t) => t.type === txType)
      .reduce((acc, t) => acc + (t.amountInEur ?? t.amount), 0);

  const renderTransactionRow = (tx: Transaction) => {
    const isExpense = tx.type === "EXPENSE";
    const isCompleted = tx.status === "COMPLETED";
    const isOverdue =
      !isCompleted &&
      tx.status === "PLANNED" &&
      Boolean(tx.expectedDate) &&
      tx.expectedDate!.slice(0, 10) < getLocalTodayISO();
    const displayDate = isCompleted
      ? tx.actualDate
        ? formatDateDDMMYYYY(tx.actualDate)
        : "Đã xong"
      : tx.expectedDate
      ? `Dự: ${formatDateDDMMYYYY(tx.expectedDate)}`
      : "Chưa hẹn";

    // Chi tiết bill chỉ áp dụng cho giao dịch chi đã hoàn thành.
    const canHaveReceipt = isExpense && isCompleted;
    const receipt = tx.receipt ?? null;
    const txAmountMinor =
      typeof tx.amountMinor === "number"
        ? tx.amountMinor
        : parseAmountToMinor(tx.amount, tx.currency) ?? 0;
    const receiptMismatch = receipt
      ? Math.abs(receipt.totalMinor - txAmountMinor) > 1
      : false;

    return (
      <div
        key={tx.id}
        className="p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
              isExpense
                ? "bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
            }`}
          >
            {isExpense ? (
              <TrendingDown className="w-5 h-5" />
            ) : (
              <TrendingUp className="w-5 h-5" />
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm text-zinc-900 dark:text-zinc-50">
                {tx.title}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                {`${formatOwnerLabel(tx.payer)} ${isExpense ? "chi" : "thu"}`}
              </span>
              {tx.beneficiary && (
                <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300">
                  Cho: {formatOwnerLabel(tx.beneficiary)}
                </span>
              )}
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 ${
                  isCompleted
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                }`}
              >
                {isCompleted ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" /> Đã thu/chi
                  </>
                ) : (
                  <>
                    <Clock className="w-3 h-3" /> Dự kiến
                  </>
                )}
              </span>
              {isOverdue && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  Quá hạn
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {displayDate}
              </span>
              {tx.account && <span>• Tài khoản: {tx.account.name}</span>}
            </div>

            {tx.notes && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">
                {tx.notes}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-100 dark:border-zinc-800">
          <div className="text-right">
            <span
              className={`font-black text-sm sm:text-base ${
                isExpense
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {isExpense ? "-" : "+"}
              {formatCurrency(tx.amount, tx.currency)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isCompleted && (
              <button
                onClick={async () => {
                  await onMarkComplete(tx.id, tx);
                }}
                title={isExpense ? "Xác nhận đã chi & nhập ngày thực tế" : "Xác nhận đã thu & nhập ngày thực tế"}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-semibold shadow-sm transition-all whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isExpense ? "Xác nhận đã chi" : "Xác nhận đã thu"}</span>
              </button>
            )}

            {canHaveReceipt && (
              <button
                type="button"
                onClick={() => onOpenReceipt(tx)}
                title={
                  receipt
                    ? receiptMismatch
                      ? `Chi tiết bill: ${receipt.itemCount} món, tổng bill ${formatMoney(
                          receipt.totalMinor,
                          receipt.currency || tx.currency
                        )} lệch so với giao dịch ${formatMoney(txAmountMinor, tx.currency)}`
                      : "Xem hoặc sửa chi tiết bill"
                    : "Thêm chi tiết bill (món đã mua)"
                }
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  receiptMismatch
                    ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/60"
                    : "border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/60"
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>
                  {receipt
                    ? receiptMismatch
                      ? `${receipt.itemCount} món · ${formatMoney(
                          receipt.totalMinor,
                          receipt.currency || tx.currency
                        )}`
                      : `${receipt.itemCount} món`
                    : "Chi tiết bill"}
                </span>
              </button>
            )}

            <button
              onClick={() => onEditTransaction(tx)}
              title="Sửa giao dịch (có lưu lịch sử)"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-blue-900 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
            >
              <Pencil className="w-3.5 h-3.5" />
              Sửa
            </button>

            <button
              onClick={() => onArchiveTransaction(tx)}
              title="Lưu trữ giao dịch (không xoá cứng)"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Archive className="w-3.5 h-3.5" />
              Lưu trữ
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* TAB CON: SỔ GIAO DỊCH | MÓN ĐÃ MUA */}
      <div className="flex w-full overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-1 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:w-fit">
        {[
          { id: "ledger" as const, label: "Sổ giao dịch", Icon: Receipt },
          { id: "products" as const, label: "Món đã mua", Icon: ShoppingBasket },
        ].map((item) => {
          const active = subTab === item.id;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              aria-pressed={active}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors sm:flex-none ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-zinc-600 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {subTab === "products" ? (
        <ProductsView />
      ) : (
        <>
      {/* THANH CÔNG CỤ TÌM KIẾM & BỘ LỌC */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Ô tìm kiếm */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm nội dung thu chi, ghi chú, ngân hàng..."
              className="w-full pl-10 pr-4 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Một hàng chip lọc duy nhất: loại và trạng thái không tách rời */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: "ALL", label: "Tất cả", type: true, status: true },
              { id: "INCOME", label: "Thu", type: true, status: false },
              { id: "EXPENSE", label: "Chi", type: true, status: false },
              { id: "PLANNED", label: `Dự kiến (${plannedList.length})`, type: false, status: true },
              { id: "COMPLETED", label: `Đã xong (${completedList.length})`, type: false, status: true },
            ].map((item) => {
              const active = item.type
                ? item.id === "ALL"
                  ? filterType === "ALL" && filterStatus === "ALL"
                  : filterType === item.id
                : filterStatus === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.type) {
                      setFilterType(item.id as typeof filterType);
                      setFilterStatus("ALL");
                    } else {
                      setFilterStatus(item.id as typeof filterStatus);
                      setFilterType("ALL");
                    }
                  }}
                  className={`min-h-9 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-blue-500 bg-blue-600 text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* PHẦN 1: CHƯA THỰC HIỆN (GẦN NHẤT → XA NHẤT) */}
      {(filterStatus === "ALL" || filterStatus === "PLANNED") && (
        <div className="bg-white dark:bg-zinc-900 border border-amber-200/80 dark:border-amber-900/50 rounded-3xl overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setPlannedCollapsed((prev) => !prev)}
            className="w-full p-4 sm:p-5 bg-amber-50/60 dark:bg-amber-950/20 border-b border-amber-100 dark:border-amber-900/40 flex flex-wrap items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                  Chưa thực hiện / Dự kiến ({plannedList.length})
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Sắp xếp từ ngày gần nhất đến xa nhất
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {plannedList.length > 0 && (
                <div className="flex items-center gap-2 text-xs font-bold">
                  {sumEur(plannedList, "INCOME") > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100/80 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      +{formatCurrency(sumEur(plannedList, "INCOME"))}
                    </span>
                  )}
                  {sumEur(plannedList, "EXPENSE") > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-red-100/80 dark:bg-red-950 text-red-700 dark:text-red-300">
                      -{formatCurrency(sumEur(plannedList, "EXPENSE"))}
                    </span>
                  )}
                </div>
              )}
              {plannedCollapsed ? (
                <ChevronDown className="w-4 h-4 text-zinc-500" />
              ) : (
                <ChevronUp className="w-4 h-4 text-zinc-500" />
              )}
            </div>
          </button>

          {!plannedCollapsed && (
            plannedList.length === 0 ? (
              <div className="text-center py-8 text-zinc-400 text-sm">
                Không có khoản dự kiến nào sắp tới.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {plannedList.map(renderTransactionRow)}
              </div>
            )
          )}
        </div>
      )}

      {/* PHẦN 2: ĐÃ THỰC HIỆN (MỚI NHẤT TRÊN CÙNG) */}
      {(filterStatus === "ALL" || filterStatus === "COMPLETED") && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => setCompletedCollapsed((prev) => !prev)}
            className="w-full p-4 sm:p-5 bg-emerald-50/50 dark:bg-emerald-950/15 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                  Đã thực hiện ({completedList.length})
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Sắp xếp giao dịch mới nhất lên trên cùng
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {completedList.length > 0 && (
                <div className="flex items-center gap-2 text-xs font-bold">
                  {sumEur(completedList, "INCOME") > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100/80 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      +{formatCurrency(sumEur(completedList, "INCOME"))}
                    </span>
                  )}
                  {sumEur(completedList, "EXPENSE") > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-red-100/80 dark:bg-red-950 text-red-700 dark:text-red-300">
                      -{formatCurrency(sumEur(completedList, "EXPENSE"))}
                    </span>
                  )}
                </div>
              )}
              {completedCollapsed ? (
                <ChevronDown className="w-4 h-4 text-zinc-500" />
              ) : (
                <ChevronUp className="w-4 h-4 text-zinc-500" />
              )}
            </div>
          </button>

          {!completedCollapsed && (
            completedList.length === 0 ? (
              <div className="text-center py-8 text-zinc-400 text-sm">
                Chưa có giao dịch nào đã hoàn thành.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {completedList.map(renderTransactionRow)}
              </div>
            )
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
};
