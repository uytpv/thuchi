"use client";

import React, { useState, useMemo } from "react";
import { formatDateDDMMYYYY, getLocalTodayISO } from "@/lib/schedule";
import { formatMoney, parseAmountToMinor } from "@/lib/money";
import {
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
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
  Upload,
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
  toAccount?: Account | null;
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
  onOpenImport?: () => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  selectedOwner,
  onMarkComplete,
  onArchiveTransaction,
  onEditTransaction,
  onOpenReceipt,
  onOpenImport,
}) => {
  const [subTab, setSubTabState] = useState<"ledger" | "products">(() =>
    typeof window !== "undefined" && window.location.pathname.startsWith("/transactions/products")
      ? "products"
      : "ledger"
  );
  const [filterType, setFilterTypeState] = useState<"ALL" | "INCOME" | "EXPENSE">(() => {
    if (typeof window === "undefined") return "ALL";
    const t = new URLSearchParams(window.location.search).get("type");
    return t === "INCOME" || t === "EXPENSE" ? t : "ALL";
  });
  const [filterStatus, setFilterStatusState] = useState<"ALL" | "PLANNED" | "COMPLETED">(() => {
    if (typeof window === "undefined") return "ALL";
    const s = new URLSearchParams(window.location.search).get("status");
    return s === "PLANNED" || s === "COMPLETED" ? s : "ALL";
  });

  const syncUrl = (nextSub: "ledger" | "products", nextType: string, nextStatus: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.pathname = nextSub === "products" ? "/transactions/products" : "/transactions";
    if (nextType === "ALL") url.searchParams.delete("type");
    else url.searchParams.set("type", nextType);
    if (nextStatus === "ALL") url.searchParams.delete("status");
    else url.searchParams.set("status", nextStatus);
    const next = `${url.pathname}${url.search}`;
    if (next !== `${window.location.pathname}${window.location.search}`) {
      window.history.pushState({}, "", next);
    }
  };

  const setSubTab = (next: "ledger" | "products") => {
    setSubTabState(next);
    syncUrl(next, filterType, filterStatus);
  };
  const setFilterType = (next: "ALL" | "INCOME" | "EXPENSE") => {
    setFilterTypeState(next);
    syncUrl(subTab, next, filterStatus);
  };
  const setFilterStatus = (next: "ALL" | "PLANNED" | "COMPLETED") => {
    setFilterStatusState(next);
    syncUrl(subTab, filterType, next);
  };

  React.useEffect(() => {
    const onPopState = () => {
      setSubTabState(
        window.location.pathname.startsWith("/transactions/products") ? "products" : "ledger"
      );
      const params = new URLSearchParams(window.location.search);
      const t = params.get("type");
      setFilterTypeState(t === "INCOME" || t === "EXPENSE" ? t : "ALL");
      const s = params.get("status");
      setFilterStatusState(s === "PLANNED" || s === "COMPLETED" ? s : "ALL");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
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
    const isTransfer = tx.type === "TRANSFER";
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
        className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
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

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-sm">
                {tx.title}
              </span>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {`${formatOwnerLabel(tx.payer)} ${isTransfer ? "chuyển" : isExpense ? "chi" : "thu"}`}
              </span>
              {tx.beneficiary && (
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-600 dark:bg-blue-950 dark:text-blue-300">
                  Cho: {formatOwnerLabel(tx.beneficiary)}
                </span>
              )}
              <span
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                  isCompleted
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                }`}
              >
                {isCompleted ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> {isTransfer ? "Đã chuyển" : "Đã thu/chi"}
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5" /> Dự kiến
                  </>
                )}
              </span>
              {isOverdue && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  Quá hạn
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" /> {displayDate}
              </span>
              {tx.account && (
                <span>
                  • {isTransfer && tx.toAccount ? `${tx.account.name} → ${tx.toAccount.name}` : `Tài khoản: ${tx.account.name}`}
                </span>
              )}
            </div>

            {tx.notes && (
              <p className="text-sm italic text-zinc-500 dark:text-zinc-400">
                {tx.notes}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:border-t-0 sm:pt-0">
          <div className="text-right">
            <span
              className={`text-lg font-black sm:text-base ${
                isTransfer
                  ? "text-zinc-700 dark:text-zinc-200"
                  : isExpense
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {isTransfer ? "" : isExpense ? "-" : "+"}
              {formatCurrency(tx.amount, tx.currency)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {!isCompleted && (
              <button
                type="button"
                onClick={async () => {
                  await onMarkComplete(tx.id, tx);
                }}
                title={
                  isTransfer
                    ? "Xác nhận đã chuyển & nhập ngày thực tế"
                    : isExpense
                    ? "Xác nhận đã chi & nhập ngày thực tế"
                    : "Xác nhận đã thu & nhập ngày thực tế"
                }
                className="flex min-h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-95 sm:w-auto sm:min-h-9 sm:px-2.5 sm:py-1.5 sm:text-xs"
              >
                <Check className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                <span>{isTransfer ? "Xác nhận đã chuyển" : isExpense ? "Xác nhận đã chi" : "Xác nhận đã thu"}</span>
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
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors sm:min-h-9 sm:px-2.5 sm:py-1.5 sm:text-xs ${
                  receiptMismatch
                    ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/60"
                    : "border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/60"
                }`}
              >
                <Receipt className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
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
              type="button"
              onClick={() => onEditTransaction(tx)}
              title="Sửa giao dịch (có lưu lịch sử)"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-blue-900 dark:hover:bg-blue-950/40 dark:hover:text-blue-300 sm:min-h-9 sm:px-2.5 sm:py-1.5 sm:text-xs"
            >
              <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              Sửa
            </button>

            <button
              type="button"
              onClick={() => onArchiveTransaction(tx)}
              title="Lưu trữ giao dịch (không xoá cứng)"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400 sm:min-h-9 sm:px-2.5 sm:py-1.5 sm:text-xs"
            >
              <Archive className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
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
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {/* Ô tìm kiếm */}
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Tìm kiếm giao dịch"
                placeholder="Tìm nội dung, ghi chú, ngân hàng..."
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-10 pr-3 text-base text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:text-sm"
              />
            </div>

            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                title="Nhập sao kê ngân hàng từ file CSV"
                className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-700 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-900 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
              >
                <Upload className="h-4 w-4" />
                Nhập CSV
              </button>
            )}
          </div>

          {/* Chip lọc: xuống dòng gọn trên điện thoại, không bị cắt ngang */}
          <div className="flex flex-wrap items-center gap-1.5">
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
                  aria-pressed={active}
                  className={`min-h-11 whitespace-nowrap rounded-xl border px-3 py-2 text-sm font-semibold transition-colors sm:min-h-9 sm:py-1.5 sm:text-xs ${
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
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
