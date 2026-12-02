"use client";

import React, { useState } from "react";
import { formatDateDDMMYYYY } from "@/lib/schedule";
import {
  TrendingUp,
  TrendingDown,
  Calendar,
  Filter,
  Check,
  Trash2,
  CheckCircle2,
  Clock,
  Search,
} from "lucide-react";

interface Account {
  id: string;
  name: string;
  currency: string;
}

interface Transaction {
  id: string;
  title: string;
  type: string;
  amount: number;
  currency: string;
  amountInEur: number;
  payer: string;
  beneficiary: string;
  expectedDate?: string;
  actualDate?: string;
  status: string;
  notes?: string;
  iban?: string;
  viite?: string;
  account?: Account;
}

interface TransactionsViewProps {
  transactions: Transaction[];
  selectedOwner: string;
  onRefresh: () => void;
  onMarkComplete: (id: string) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  selectedOwner,
  onRefresh,
  onMarkComplete,
  onDeleteTransaction,
}) => {
  const [filterType, setFilterType] = useState<"ALL" | "INCOME" | "EXPENSE">("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "PLANNED" | "COMPLETED">("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  const formatCurrency = (amount: number, currency: string = "EUR") => {
    if (currency === "VND") {
      return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
    }
    return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(amount);
  };

  const filtered = transactions.filter((t) => {
    // Lọc theo người dùng (Uy, Huệ, Quán, Tất cả)
    if (selectedOwner !== "ALL") {
      if (t.payer !== selectedOwner && t.beneficiary !== selectedOwner) return false;
    }
    // Lọc theo loại (Thu / Chi)
    if (filterType !== "ALL" && t.type !== filterType) return false;
    // Lọc theo trạng thái
    if (filterStatus !== "ALL" && t.status !== filterStatus) return false;
    // Tìm kiếm từ khóa
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchTitle = t.title.toLowerCase().includes(term);
      const matchNotes = t.notes ? t.notes.toLowerCase().includes(term) : false;
      const matchAccount = t.account ? t.account.name.toLowerCase().includes(term) : false;
      if (!matchTitle && !matchNotes && !matchAccount) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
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

          {/* Bộ lọc loại & trạng thái */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {/* Lọc Thu/Chi */}
            <div className="flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl text-xs font-semibold">
              {[
                { id: "ALL", label: "Tất cả" },
                { id: "INCOME", label: "Thu" },
                { id: "EXPENSE", label: "Chi" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setFilterType(item.id as typeof filterType)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterType === item.id
                      ? "bg-white dark:bg-zinc-700 text-blue-600 dark:text-blue-400 shadow-sm"
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Lọc Trạng thái */}
            <div className="flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl text-xs font-semibold">
              {[
                { id: "ALL", label: "Toàn bộ" },
                { id: "PLANNED", label: "Dự kiến" },
                { id: "COMPLETED", label: "Đã xong" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setFilterStatus(item.id as typeof filterStatus)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === item.id
                      ? "bg-white dark:bg-zinc-700 text-blue-600 dark:text-blue-400 shadow-sm"
                      : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* DANH SÁCH GIAO DỊCH */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
            Sổ ghi chép giao dịch ({filtered.length})
          </h2>
          <span className="text-xs text-zinc-500">
            {selectedOwner === "ALL" ? "Toàn bộ gia đình & quán" : `Dành riêng: ${selectedOwner}`}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-12 text-zinc-400 text-sm">
            Không tìm thấy giao dịch nào phù hợp với bộ lọc.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {filtered.map((tx) => {
              const isExpense = tx.type === "EXPENSE";
              const isCompleted = tx.status === "COMPLETED";
              const displayDate = isCompleted
                ? tx.actualDate
                  ? formatDateDDMMYYYY(tx.actualDate)
                  : "Đã xong"
                : tx.expectedDate
                ? `Dự: ${formatDateDDMMYYYY(tx.expectedDate)}`
                : "Chưa hẹn";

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
                          {tx.payer === "UY"
                            ? "Uy"
                            : tx.payer === "HUE"
                            ? "Huệ"
                            : tx.payer === "QUAN"
                            ? "Quán"
                            : "Chung"}{" "}
                          {isExpense ? "chi" : "thu"}
                        </span>
                        {tx.beneficiary && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300">
                            Cho: {tx.beneficiary === "UY" ? "Uy" : tx.beneficiary === "HUE" ? "Huệ" : tx.beneficiary === "QUAN" ? "Quán" : "Gia đình"}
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
                      </div>

                      <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> {displayDate}
                        </span>
                        {tx.account && (
                          <span>• Tài khoản: {tx.account.name}</span>
                        )}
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

                    <div className="flex items-center gap-1.5">
                      {!isCompleted && (
                        <button
                          onClick={async () => {
                            await onMarkComplete(tx.id);
                            onRefresh();
                          }}
                          title="Đánh dấu đã hoàn thành"
                          className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-all"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={async () => {
                          if (confirm(`Bạn có chắc muốn xóa giao dịch "${tx.title}" không?`)) {
                            await onDeleteTransaction(tx.id);
                            onRefresh();
                          }
                        }}
                        title="Xóa giao dịch"
                        className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
