"use client";

import React, { useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Clock,
  ArrowRight,
  ShieldAlert,
  Wallet,
  Copy,
  Check,
} from "lucide-react";

interface Account {
  id: string;
  name: string;
  owner: string;
  currency: string;
  currentBalance: number;
  color?: string;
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
  virtualBarcode?: string;
  account?: Account;
}

interface ForecastPeriod {
  days: number;
  income: number;
  expense: number;
  netChange: number;
  projectedBalance: number;
  status: string;
  upcomingCount: number;
  items: Transaction[];
}

interface DashboardData {
  accounts: Account[];
  totalBalanceEur: number;
  balanceByOwner: Record<string, number>;
  setting: {
    eurVndRate: number;
    warningThreshold: number;
  };
  forecast: {
    days7: ForecastPeriod;
    days15: ForecastPeriod;
    days30: ForecastPeriod;
  };
  recentTransactions: Transaction[];
}

interface DashboardViewProps {
  data: DashboardData;
  selectedOwner: string;
  onRefresh: () => void;
  onMarkComplete: (id: string) => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  selectedOwner,
  onRefresh,
  onMarkComplete,
}) => {
  const [selectedForecastDays, setSelectedForecastDays] = useState<7 | 15 | 30>(7);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const formatCurrency = (amount: number, currency: string = "EUR") => {
    if (currency === "VND") {
      return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
    }
    return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(amount);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const currentForecast =
    selectedForecastDays === 7
      ? data.forecast.days7
      : selectedForecastDays === 15
      ? data.forecast.days15
      : data.forecast.days30;

  // Lọc các khoản sắp tới theo người được chọn
  const filteredUpcoming = currentForecast.items.filter((item) => {
    if (selectedOwner === "ALL") return true;
    return item.payer === selectedOwner || item.beneficiary === selectedOwner;
  });

  return (
    <div className="space-y-6">
      {/* 1. KHỐI TỔNG SỐ DƯ HIỆN TẠI */}
      <section className="bg-gradient-to-br from-zinc-900 via-indigo-950 to-zinc-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-zinc-400 text-xs sm:text-sm font-medium">
              <Wallet className="w-4 h-4 text-blue-400" />
              <span>
                {selectedOwner === "ALL"
                  ? "Tổng số dư toàn bộ quỹ gia đình & quán"
                  : `Tổng số dư ví ${
                      selectedOwner === "UY"
                        ? "Uy"
                        : selectedOwner === "HUE"
                        ? "Huệ"
                        : "Quán Noah"
                    }`}
              </span>
            </div>
            <div className="text-3xl sm:text-4xl font-black tracking-tight text-white mt-1">
              {formatCurrency(
                selectedOwner === "ALL"
                  ? data.totalBalanceEur
                  : data.balanceByOwner[selectedOwner] || 0
              )}
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Đã bao gồm tài khoản S-Pankki, Holvi và quy đổi tài khoản Việt Nam (tỷ giá: 1€ ={" "}
              {data.setting.eurVndRate.toLocaleString()} ₫)
            </p>
          </div>

          {/* Phân rã ví của từng người */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10 text-xs sm:text-sm">
            <div className="text-center px-2 py-1">
              <span className="text-zinc-300 block text-xs">Ví Uy</span>
              <span className="font-bold text-blue-300">
                {formatCurrency(data.balanceByOwner["UY"] || 0)}
              </span>
            </div>
            <div className="text-center px-2 py-1 border-x border-white/10">
              <span className="text-zinc-300 block text-xs">Ví Huệ</span>
              <span className="font-bold text-purple-300">
                {formatCurrency(data.balanceByOwner["HUE"] || 0)}
              </span>
            </div>
            <div className="text-center px-2 py-1">
              <span className="text-zinc-300 block text-xs">Quán Noah</span>
              <span className="font-bold text-amber-300">
                {formatCurrency(data.balanceByOwner["QUAN"] || 0)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. KHỐI DỰ BÁO DÒNG TIỀN (Trọng tâm yêu cầu) */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50">
                Dự báo dòng tiền & Khuyến nghị
              </h2>
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                AI Engine
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              Dựa trên lịch định kỳ (tiền nhà, tiền điện, mặt bằng, trả góp, bảo hiểm...) và ngày dự thu
            </p>
          </div>

          {/* Nút chọn khung thời gian 7, 15, 30 ngày */}
          <div className="inline-flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-2xl text-xs sm:text-sm font-semibold">
            {[7, 15, 30].map((days) => (
              <button
                key={days}
                onClick={() => setSelectedForecastDays(days as 7 | 15 | 30)}
                className={`px-3.5 py-1.5 rounded-xl transition-all ${
                  selectedForecastDays === days
                    ? "bg-white dark:bg-zinc-700 text-blue-600 dark:text-blue-400 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                {days} ngày tới
              </button>
            ))}
          </div>
        </div>

        {/* BANNER CẢNH BÁO THÂM HỤT / AN TOÀN */}
        {currentForecast.status === "DEFICIT" ? (
          <div className="bg-red-500/10 border-2 border-red-500/30 rounded-2xl p-4 sm:p-5 flex items-start gap-4 text-red-700 dark:text-red-400 animate-pulse">
            <div className="p-2.5 bg-red-500/20 rounded-xl">
              <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm sm:text-base leading-tight">
                CẢNH BÁO NGUY CƠ ÂM QUỸ: Dự kiến thiếu hụt {formatCurrency(Math.abs(currentForecast.projectedBalance))} trong {selectedForecastDays} ngày tới!
              </h3>
              <p className="text-xs sm:text-sm text-red-600/90 dark:text-red-300">
                Tổng các khoản chi sắp tới ({formatCurrency(currentForecast.expense)}) vượt quá số dư hiện tại cộng dự thu. 
                <strong> Hành động khuyến nghị:</strong> Tạm hoãn các khoản chi mua sắm cá nhân, liên hệ giãn nợ hoặc ưu tiên nguồn tiền bù vào tài khoản.
              </p>
            </div>
          </div>
        ) : currentForecast.status === "WARNING" ? (
          <div className="bg-amber-500/10 border-2 border-amber-500/30 rounded-2xl p-4 sm:p-5 flex items-start gap-4 text-amber-800 dark:text-amber-300">
            <div className="p-2.5 bg-amber-500/20 rounded-xl">
              <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm sm:text-base leading-tight">
                CHÚ Ý: Số dư dự kiến xuống mức nhạy cảm ({formatCurrency(currentForecast.projectedBalance)})
              </h3>
              <p className="text-xs sm:text-sm text-amber-700 dark:text-amber-200">
                Số dư còn lại đang tiệm cận mức an toàn tối thiểu ({formatCurrency(data.setting.warningThreshold)}). Cần kiểm soát các khoản chi đột xuất để tránh bị động.
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex items-start gap-4 text-emerald-800 dark:text-emerald-300">
            <div className="p-2.5 bg-emerald-500/20 rounded-xl">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-sm sm:text-base leading-tight">
                Dòng tiền an toàn: Dự kiến số dư đạt {formatCurrency(currentForecast.projectedBalance)}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-700 dark:text-emerald-200">
                Dự thu đủ bù đắp các chi phí sắp tới hạn. Tình hình tài chính trong {selectedForecastDays} ngày tới ở trạng thái ổn định.
              </p>
            </div>
          </div>
        )}

        {/* 3 CHỈ SỐ DỰ BÁO: DỰ THU | DỰ CHI | SỐ DƯ DỰ KIẾN */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Dự thu {selectedForecastDays} ngày tới
              </span>
              <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1.5">
                <TrendingUp className="w-5 h-5" />
                +{formatCurrency(currentForecast.income)}
              </div>
            </div>
            <span className="text-xs bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 px-2.5 py-1 rounded-lg font-medium">
              +{currentForecast.items.filter((i) => i.type === "INCOME").length} khoản
            </span>
          </div>

          <div className="bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Dự chi {selectedForecastDays} ngày tới
              </span>
              <div className="text-xl sm:text-2xl font-bold text-red-600 dark:text-red-400 mt-1 flex items-center gap-1.5">
                <TrendingDown className="w-5 h-5" />
                -{formatCurrency(currentForecast.expense)}
              </div>
            </div>
            <span className="text-xs bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 px-2.5 py-1 rounded-lg font-medium">
              -{currentForecast.items.filter((i) => i.type === "EXPENSE").length} khoản
            </span>
          </div>

          <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                Số dư dự kiến sau {selectedForecastDays} ngày
              </span>
              <div
                className={`text-xl sm:text-2xl font-black mt-1 ${
                  currentForecast.projectedBalance < 0
                    ? "text-red-600"
                    : "text-blue-700 dark:text-blue-300"
                }`}
              >
                {formatCurrency(currentForecast.projectedBalance)}
              </div>
            </div>
            <div className="text-right text-xs text-blue-600 dark:text-blue-400 font-medium">
              Thay đổi: {currentForecast.netChange >= 0 ? "+" : ""}
              {formatCurrency(currentForecast.netChange)}
            </div>
          </div>
        </div>

        {/* DANH SÁCH CÁC KHOẢN TỚI HẠN TRONG KỲ */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-500" />
              Các khoản tới hạn trong {selectedForecastDays} ngày tới ({filteredUpcoming.length})
            </h3>
          </div>

          {filteredUpcoming.length === 0 ? (
            <div className="text-center py-8 text-zinc-400 text-sm border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
              Không có khoản thu/chi nào tới hạn trong {selectedForecastDays} ngày tới.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-100 dark:border-zinc-800 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900/50">
              {filteredUpcoming.map((item) => {
                const dateStr = item.expectedDate
                  ? new Date(item.expectedDate).toLocaleDateString("vi-VN")
                  : "Chưa hẹn";
                const isExpense = item.type === "EXPENSE";

                return (
                  <div
                    key={item.id}
                    className="p-3.5 sm:p-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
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

                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-zinc-900 dark:text-zinc-50">
                            {item.title}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                            {item.payer === "UY"
                              ? "Uy trả"
                              : item.payer === "HUE"
                              ? "Huệ trả"
                              : item.payer === "QUAN"
                              ? "Quán trả"
                              : "Chung"}
                          </span>
                          {item.beneficiary && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300">
                              Cho: {item.beneficiary === "UY" ? "Uy" : item.beneficiary === "HUE" ? "Huệ" : item.beneficiary === "QUAN" ? "Quán" : "Gia đình"}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                            <Calendar className="w-3.5 h-3.5" /> Hạn: {dateStr}
                          </span>
                          {item.account && (
                            <span>• Tài khoản: {item.account.name}</span>
                          )}
                        </div>

                        {/* Tiện ích hóa đơn Phần Lan (Viite, IBAN) */}
                        {item.viite && (
                          <div className="text-[11px] flex items-center gap-2 text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-800/80 px-2 py-1 rounded-lg font-mono">
                            <span>Viite: {item.viite}</span>
                            <button
                              onClick={() => handleCopy(item.viite!, `viite-${item.id}`)}
                              className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
                            >
                              {copiedId === `viite-${item.id}` ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              Copy
                            </button>
                          </div>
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
                          {formatCurrency(item.amount, item.currency)}
                        </span>
                        <div className="text-[10px] text-zinc-400">
                          {item.notes || "Dự kiến"}
                        </div>
                      </div>

                      {/* Nút Hoàn thành 1 chạm */}
                      <button
                        onClick={async () => {
                          await onMarkComplete(item.id);
                          onRefresh();
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-semibold shadow-sm transition-all whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã xong</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
