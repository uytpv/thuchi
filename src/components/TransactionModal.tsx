"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { X, Check, TrendingUp, TrendingDown, Repeat, Calendar } from "lucide-react";
import { FamilyMember } from "./LoginModal";
import {
  generateInstallmentDates,
  getLocalTodayISO,
  formatDateDDMMYYYY,
  isoToDDMMYYYY,
  ddmmyyyyToISO,
  RepeatMode,
  RepeatIntervalUnit,
} from "@/lib/schedule";
import { formatMoney, isAmountExpression, parseAmountToMinor } from "@/lib/money";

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

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
  members: FamilyMember[];
  currentUser: FamilyMember | null;
  onSuccess: () => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  accounts,
  categories,
  members,
  currentUser,
  onSuccess,
}) => {
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [payer, setPayer] = useState(currentUser?.username || "uy");
  const [beneficiary, setBeneficiary] = useState("chung");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(() => getLocalTodayISO());
  const isPastDate = date < getLocalTodayISO();
  // Mặc định theo nguyên tắc cũ: ngày quá khứ = đã thu/chi, hôm nay & tương lai = dự kiến.
  const [isConfirmed, setIsConfirmed] = useState(isPastDate);
  const status: "PLANNED" | "COMPLETED" = isConfirmed ? "COMPLETED" : "PLANNED";
  const [dateDisplay, setDateDisplay] = useState(() => isoToDDMMYYYY(getLocalTodayISO()));
  const datePickerRef = useRef<HTMLInputElement>(null);
  const [notes, setNotes] = useState("");
  const [isRepeating, setIsRepeating] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("FIXED_DAY_MONTHLY");
  const [fixedDay, setFixedDay] = useState(() => new Date().getDate());
  const [selectedDays, setSelectedDays] = useState<number[]>([5, 20]);
  const [repeatCount, setRepeatCount] = useState("6");
  const [intervalUnit, setIntervalUnit] = useState<RepeatIntervalUnit>("MONTH");
  const [loading, setLoading] = useState(false);

  // Khi người dùng đăng nhập thay đổi, tự động gán người chi là người đó
  useEffect(() => {
    if (currentUser) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- gán người chi mặc định khi mở form
      setPayer(currentUser.username);
    }
  }, [currentUser, isOpen]);

  // Đồng bộ ngày cố định mặc định khi đổi ngày bắt đầu (từ lịch hoặc nhập tay dd/mm/yyyy)
  const handleDateChange = (newIsoDate: string) => {
    setDate(newIsoDate);
    setDateDisplay(isoToDDMMYYYY(newIsoDate));
    // Đổi ngày thì áp lại đúng nguyên tắc mặc định: quá khứ đã thu/chi, còn lại dự kiến.
    setIsConfirmed(newIsoDate < getLocalTodayISO());
    if (newIsoDate) {
      const parsed = new Date(`${newIsoDate}T12:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        setFixedDay(parsed.getDate());
      }
    }
  };

  const handleDateTextChange = (raw: string) => {
    // Cho phép nhập tự do hoặc tự chèn dấu / theo dd/mm/yyyy
    const cleaned = raw.replace(/[^\d/]/g, "").slice(0, 10);
    setDateDisplay(cleaned);
    const iso = ddmmyyyyToISO(cleaned);
    if (iso) {
      setDate(iso);
      setIsConfirmed(iso < getLocalTodayISO());
      const parsed = new Date(`${iso}T12:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        setFixedDay(parsed.getDate());
      }
    }
  };

  const toggleDayInMonth = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort((a, b) => a - b)
    );
  };

  const previewDates = useMemo(() => {
    if (!isRepeating) return [];
    const count = parseInt(repeatCount, 10);
    if (Number.isNaN(count) || count < 2) return [];
    return generateInstallmentDates(date, {
      mode: repeatMode,
      fixedDay,
      selectedDays,
      repeatCount: count,
      intervalUnit,
    });
  }, [isRepeating, date, repeatMode, fixedDay, selectedDays, repeatCount, intervalUnit]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !amount) {
      alert("Vui lòng nhập tiêu đề và số tiền");
      return;
    }

    const parsedRepeatCount = parseInt(repeatCount, 10);
    if (isRepeating && (Number.isNaN(parsedRepeatCount) || parsedRepeatCount < 2)) {
      alert("Số lần lặp phải từ 2 kỳ trở lên");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          type,
          amount,
          currency,
          payer,
          beneficiary,
          accountId,
          categoryId: categoryId || undefined,
          status,
          expectedDate: status === "PLANNED" || isRepeating ? date : undefined,
          actualDate: status === "COMPLETED" ? date : undefined,
          notes,
          repeat: isRepeating
            ? {
                mode: repeatMode,
                fixedDay,
                selectedDays,
                repeatCount: parsedRepeatCount,
                intervalUnit,
              }
            : undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        onSuccess();
        onClose();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl w-full max-w-lg shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-base sm:text-lg text-zinc-900 dark:text-zinc-50">
              Nhập giao dịch thu / chi
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {/* Chọn Loại: Thu hoặc Chi */}
          <div className="grid grid-cols-2 gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setType("EXPENSE")}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-sm transition-all ${
                type === "EXPENSE"
                  ? "bg-red-600 text-white shadow-md shadow-red-500/20"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <TrendingDown className="w-4 h-4" /> Khoản chi (-)
            </button>
            <button
              type="button"
              onClick={() => setType("INCOME")}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-sm transition-all ${
                type === "INCOME"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <TrendingUp className="w-4 h-4" /> Khoản thu (+)
            </button>
          </div>

          {/* Số tiền & Tiền tệ */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
              Số tiền
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) =>
                  setAmount(e.target.value.replace(/[^\d.,+\-*/()×÷\s]/g, ""))
                }
                placeholder="15 hoặc 10+5"
                className="flex-1 px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-lg font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="px-3 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-sm font-semibold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="EUR">EUR (€)</option>
                <option value="VND">VND (₫)</option>
              </select>
            </div>
            {isAmountExpression(amount) &&
              (() => {
                const minor = parseAmountToMinor(amount, currency);
                return minor !== null ? (
                  <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mt-1">
                    = {formatMoney(minor, currency)}
                  </p>
                ) : (
                  <p className="text-[11px] font-semibold text-red-500 mt-1">
                    Phép tính chưa hợp lệ
                  </p>
                );
              })()}
          </div>

          {/* Tiêu đề & Gợi ý nhanh */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
              Nội dung giao dịch
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Tiền nhà Hel, Wolt, Tiền điện, Đi chợ, Học phí..."
              className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-sm text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Phân chia: Ai trả/thu & Chi cho ai (Linh hoạt cho tất cả thành viên) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                {type === "EXPENSE" ? "Ai trả tiền?" : "Ai nhận tiền?"}
              </label>
              <select
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.username}>
                    {m.avatar} {m.name}
                  </option>
                ))}
                <option value="chung">🏠 Gia đình chung</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                Chi cho ai / Cho mục đích gì?
              </label>
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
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

          {/* Tài khoản & Trạng thái tự động theo ngày */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                Tài khoản ngân hàng
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                Xác nhận thu chi
              </label>
              {isRepeating ? (
                <div className="px-3 py-2 rounded-xl text-xs font-semibold border bg-zinc-50 dark:bg-zinc-800/60 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700">
                  Các kỳ sẽ ở trạng thái dự kiến
                </div>
              ) : (
                <label
                  className={`flex items-start gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                    isConfirmed
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isConfirmed}
                    onChange={(e) => setIsConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-600"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold">
                      {isConfirmed
                        ? type === "INCOME"
                          ? "✅ Đã thu tiền"
                          : "✅ Đã chi tiền"
                        : type === "INCOME"
                        ? "⏳ Chưa thu (dự kiến)"
                        : "⏳ Chưa chi (dự kiến)"}
                    </span>
                    <span className="block text-[10px] font-medium opacity-80">
                      {isConfirmed ? "Cập nhật số dư ví ngay" : "Chỉ ghi vào dự báo"}
                    </span>
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Ngày thực hiện hoặc Ngày hẹn tới hạn (chuẩn dd/mm/yyyy) */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
              {isRepeating
                ? "Ngày bắt đầu (Kỳ 1) - dd/mm/yyyy"
                : status === "COMPLETED"
                ? "Ngày thực hiện - dd/mm/yyyy"
                : "Ngày dự thu / dự chi (Hạn chót) - dd/mm/yyyy"}
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                inputMode="numeric"
                placeholder="dd/mm/yyyy"
                value={dateDisplay}
                onChange={(e) => handleDateTextChange(e.target.value)}
                onBlur={() => {
                  if (!ddmmyyyyToISO(dateDisplay)) {
                    setDateDisplay(isoToDDMMYYYY(date));
                  }
                }}
                className="w-full px-4 py-2 pr-10 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-medium text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const el = datePickerRef.current;
                  if (el) {
                    if (typeof el.showPicker === "function") {
                      el.showPicker();
                    } else {
                      el.click();
                    }
                  }
                }}
                title="Chọn trên lịch"
                className="absolute right-2.5 p-1 text-zinc-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400 rounded-lg"
              >
                <Calendar className="w-4 h-4" />
              </button>
              <input
                ref={datePickerRef}
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Tùy chọn lặp nhiều lần / Trả góp */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-800/40 p-3.5 space-y-3">
            <label className="flex items-center justify-between cursor-pointer select-none">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <div>
                  <span className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 block">
                    Lặp lại nhiều lần / Trả góp
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Tự động tạo nhiều kỳ dự kiến (trả góp, nợ thuế, chia nhiều đợt)
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={isRepeating}
                onChange={(e) => setIsRepeating(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
              />
            </label>

            {isRepeating && (
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700 space-y-3">
                {/* Chọn kiểu lặp */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Kiểu lặp lại
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRepeatMode("MULTI_DAYS_MONTHLY")}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all text-left sm:text-center ${
                        repeatMode === "MULTI_DAYS_MONTHLY"
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
                      }`}
                    >
                      Nhiều lần/tháng (chọn ngày)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepeatMode("FIXED_DAY_MONTHLY")}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all text-left sm:text-center ${
                        repeatMode === "FIXED_DAY_MONTHLY"
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
                      }`}
                    >
                      Ngày cố định hàng tháng
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepeatMode("BY_COUNT")}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all text-left sm:text-center ${
                        repeatMode === "BY_COUNT"
                          ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                          : "bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
                      }`}
                    >
                      Theo số lần lặp
                    </button>
                  </div>
                </div>

                {/* Chi tiết theo từng kiểu lặp */}
                {repeatMode === "MULTI_DAYS_MONTHLY" && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                        Chọn các ngày trong tháng ({selectedDays.join(", ")})
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {Array.from({ length: 31 }, (_, idx) => idx + 1).map((d) => {
                        const active = selectedDays.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => toggleDayInMonth(d)}
                            className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                              active
                                ? "bg-blue-600 text-white shadow-sm"
                                : "bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 hover:border-blue-400"
                            }`}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {repeatMode === "FIXED_DAY_MONTHLY" && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                      Ngày cố định hàng tháng (1 - 31)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={fixedDay}
                      onChange={(e) =>
                        setFixedDay(Math.min(Math.max(parseInt(e.target.value, 10) || 1, 1), 31))
                      }
                      className="w-28 px-3 py-1.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}

                {repeatMode === "BY_COUNT" && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                      Khoảng cách giữa các kỳ
                    </label>
                    <select
                      value={intervalUnit}
                      onChange={(e) => setIntervalUnit(e.target.value as RepeatIntervalUnit)}
                      className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="MONTH">Mỗi tháng 1 lần (cùng ngày)</option>
                      <option value="BIWEEKLY">2 tuần 1 lần (14 ngày)</option>
                      <option value="WEEK">Mỗi tuần 1 lần (7 ngày)</option>
                    </select>
                  </div>
                )}

                {/* Số lần lặp / số kỳ trả góp */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    Số lần lặp (Tổng số kỳ trả góp)
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="number"
                      min={2}
                      max={120}
                      value={repeatCount}
                      onChange={(e) => setRepeatCount(e.target.value)}
                      className="w-24 px-3 py-1.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold text-center outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {[3, 6, 12, 24].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRepeatCount(String(preset))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                          repeatCount === String(preset)
                            ? "bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700"
                            : "bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700"
                        }`}
                      >
                        {preset} kỳ
                      </button>
                    ))}
                  </div>
                </div>

                {/* Xem trước lịch dự kiến */}
                {previewDates.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 text-xs text-blue-800 dark:text-blue-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        Sẽ tạo {previewDates.length} kỳ
                        {(() => {
                          const minor = parseAmountToMinor(amount, currency);
                          return amount && minor !== null
                            ? ` • Tổng: ${formatMoney(minor * previewDates.length, currency)}`
                            : "";
                        })()}
                      </span>
                    </div>
                    <div className="text-[11px] text-blue-700 dark:text-blue-300">
                      {previewDates
                        .slice(0, 3)
                        .map((d, i) => `Kỳ ${i + 1}: ${formatDateDDMMYYYY(d)}`)
                        .join(" • ")}
                      {previewDates.length > 3 &&
                        ` ... → Kỳ ${previewDates.length}: ${formatDateDDMMYYYY(
                          previewDates[previewDates.length - 1]
                        )}`}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Ghi chú */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
              Ghi chú thêm
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="VD: Lương đợt 1, tiền nhà, ăn uống..."
              className="w-full px-4 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Nút Submit */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-2xl font-bold text-sm shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <span>Đang lưu...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Lưu giao dịch
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
