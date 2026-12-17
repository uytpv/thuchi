"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ChevronDown,
  X,
  Check,
  TrendingUp,
  TrendingDown,
  Repeat,
  Calendar,
  AlertTriangle,
} from "lucide-react";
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
import { formatMoney, parseAmountToMinor } from "@/lib/money";
import { AmountInput } from "./AmountInput";
import { useEscapeClose } from "@/lib/use-escape-close";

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
  onSuccess: () => void | Promise<void>;
}

const ACCOUNT_ERROR = "Vui lòng chọn ví";

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  accounts,
  members,
  currentUser,
  onSuccess,
}) => {
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [payer, setPayer] = useState(currentUser?.username || "");
  const [beneficiary, setBeneficiary] = useState("chung");
  // Không mặc định sẵn ví nào: người dùng phải chủ động chọn ví cho giao dịch.
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(() => getLocalTodayISO());
  // Mặc định ngày hôm nay là đã thu/chi; chỉ ngày tương lai mới là dự kiến.
  const [isConfirmed, setIsConfirmed] = useState(true);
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
  const [showDetails, setShowDetails] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  /** Đóng form = bỏ bản nháp, tránh lần sau mở lại thấy dữ liệu cũ. */
  const resetDraft = () => {
    const today = getLocalTodayISO();
    setType("EXPENSE");
    setTitle("");
    setAmount("");
    setCurrency("EUR");
    setPayer(currentUser?.username || "");
    setBeneficiary("chung");
    setAccountId("");
    setDate(today);
    setDateDisplay(isoToDDMMYYYY(today));
    setIsConfirmed(true);
    setNotes("");
    setIsRepeating(false);
    setRepeatMode("FIXED_DAY_MONTHLY");
    setSelectedDays([5, 20]);
    setRepeatCount("6");
    setIntervalUnit("MONTH");
    setShowDetails(false);
    setError("");
    const parsed = new Date(`${today}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) setFixedDay(parsed.getDate());
  };

  const handleClose = () => {
    if (loading) return;
    resetDraft();
    onClose();
  };

  // Mỗi lần mở form: đặt lại ngày, trạng thái và bỏ chọn ví để buộc người dùng chọn ví.
  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt lại bản nháp khi mở form
    setDate(getLocalTodayISO());
    setDateDisplay(isoToDDMMYYYY(getLocalTodayISO()));
    setIsConfirmed(true);
    setError("");
    setShowDetails(false);
    setAccountId("");
    const parsed = new Date(`${getLocalTodayISO()}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) setFixedDay(parsed.getDate());
    if (currentUser) setPayer(currentUser.username);
  }, [isOpen, currentUser]);

  // Nếu ví đang chọn bị lưu trữ / danh sách thay đổi thì bỏ chọn, không tự chọn ví khác.
  useEffect(() => {
    if (!isOpen) return;
    if (accountId && !accounts.some((a) => a.id === accountId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- bỏ chọn ví không còn hợp lệ
      setAccountId("");
    }
  }, [isOpen, accounts, accountId]);

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(isOpen, handleClose, loading);

  // Đồng bộ ngày cố định mặc định khi đổi ngày bắt đầu (từ lịch hoặc nhập tay dd/mm/yyyy)
  const handleDateChange = (newIsoDate: string) => {
    setDate(newIsoDate);
    setDateDisplay(isoToDDMMYYYY(newIsoDate));
    // Đổi ngày thì áp lại đúng nguyên tắc mặc định: hôm nay & quá khứ đã thu/chi, tương lai dự kiến.
    setIsConfirmed(newIsoDate <= getLocalTodayISO());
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
      setIsConfirmed(iso <= getLocalTodayISO());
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
    setError("");
    if (!title.trim() || !amount.trim()) {
      setError("Vui lòng nhập nội dung và số tiền");
      return;
    }
    if (!accountId) {
      setError(ACCOUNT_ERROR);
      return;
    }

    const parsedRepeatCount = parseInt(repeatCount, 10);
    if (isRepeating && (Number.isNaN(parsedRepeatCount) || parsedRepeatCount < 2)) {
      setError("Số lần lặp phải từ 2 kỳ trở lên");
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
          payer: payer || "chung",
          beneficiary: beneficiary || "chung",
          accountId,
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
        // Chờ tải lại dashboard + danh sách xong rồi mới đóng form,
        // để người dùng thấy ngay số liệu mới.
        await onSuccess();
        resetDraft();
        onClose();
      } else {
        setError(data.error || "Có lỗi xảy ra khi lưu giao dịch");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Nhập giao dịch thu chi"
    >
      <div
        className="my-auto flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
              Nhập giao dịch
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Chỉ cần số tiền, nội dung, ngày và ví.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng"
            className="rounded-full p-2 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* Chọn Loại: Thu hoặc Chi */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setType("EXPENSE")}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition-all ${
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
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition-all ${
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
              Số tiền
            </label>
            <div className="flex items-start gap-2">
              <AmountInput
                required
                value={amount}
                onChange={setAmount}
                currency={currency}
                placeholder="15 hoặc 10x2"
                className="flex-1"
                inputClassName="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xl font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="min-h-12 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              >
                <option value="EUR">EUR</option>
                <option value="VND">VND</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Nội dung
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Tiền nhà, Wolt, tiền điện, đi chợ…"
              className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Ngày
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="dd/mm/yyyy"
                  value={dateDisplay}
                  onChange={(e) => handleDateTextChange(e.target.value)}
                  onBlur={() => {
                    if (!ddmmyyyyToISO(dateDisplay)) setDateDisplay(isoToDDMMYYYY(date));
                  }}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 pr-10 text-base font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
                />
                <button
                  type="button"
                  onClick={() => {
                    const el = datePickerRef.current;
                    if (el) {
                      if (typeof el.showPicker === "function") el.showPicker();
                      else el.click();
                    }
                  }}
                  title="Chọn trên lịch"
                  className="absolute right-2.5 rounded-lg p-1 text-zinc-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400"
                >
                  <Calendar className="h-4 w-4" />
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
                className={`w-full rounded-xl border bg-zinc-50 px-3 py-2.5 text-sm font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-zinc-50 ${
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
                <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                  {ACCOUNT_ERROR}
                </p>
              )}
            </div>
          </div>

          <div>
            <span className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Trạng thái
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsConfirmed(true)}
                disabled={isRepeating}
                className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-bold transition-colors disabled:opacity-50 ${
                  isConfirmed && !isRepeating
                    ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                }`}
              >
                {type === "INCOME" ? "Đã thu" : "Đã chi"}
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmed(false)}
                disabled={isRepeating}
                className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-bold transition-colors disabled:opacity-50 ${
                  !isConfirmed && !isRepeating
                    ? "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                }`}
              >
                Dự kiến
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              {isRepeating
                ? "Các kỳ lặp lại được tạo ở trạng thái dự kiến."
                : isConfirmed
                ? "Số dư cập nhật ngay."
                : "Chỉ tính vào dự báo, chưa trừ số dư."}
            </p>
          </div>

          <details
            open={showDetails}
            onToggle={(e) => setShowDetails((e.target as HTMLDetailsElement).open)}
            className="rounded-2xl border border-zinc-200 bg-zinc-50/60 dark:border-zinc-700 dark:bg-zinc-800/30"
          >
            <summary className="flex cursor-pointer select-none items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              <span>Thêm chi tiết</span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="space-y-3 border-t border-zinc-200 px-3.5 py-3 dark:border-zinc-700">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    {type === "EXPENSE" ? "Ai trả tiền?" : "Ai nhận tiền?"}
                  </label>
                  <select
                    value={payer}
                    onChange={(e) => setPayer(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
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
                  <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    Cho ai / mục đích gì?
                  </label>
                  <select
                    value={beneficiary}
                    onChange={(e) => setBeneficiary(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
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
                <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="VD: Lương đợt 1, tiền nhà, ăn uống…"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                />
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
                <label className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    <Repeat className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    Lặp lại / trả góp
                  </span>
                  <input
                    type="checkbox"
                    checked={isRepeating}
                    onChange={(e) => setIsRepeating(e.target.checked)}
                    className="h-4 w-4 accent-blue-600"
                  />
                </label>

                {isRepeating && (
                  <div className="mt-3 space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                        Kiểu lặp
                      </label>
                      <select
                        value={repeatMode}
                        onChange={(e) => setRepeatMode(e.target.value as RepeatMode)}
                        className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium outline-none dark:border-zinc-700 dark:bg-zinc-800"
                      >
                        <option value="FIXED_DAY_MONTHLY">Ngày cố định hàng tháng</option>
                        <option value="MULTI_DAYS_MONTHLY">Nhiều ngày trong tháng</option>
                        <option value="BY_COUNT">Theo số lần, chọn khoảng cách</option>
                      </select>
                    </div>

                    {repeatMode === "MULTI_DAYS_MONTHLY" && (
                      <div>
                        <span className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                          Các ngày trong tháng ({selectedDays.join(", ")})
                        </span>
                        <div className="grid grid-cols-7 gap-1">
                          {Array.from({ length: 31 }, (_, idx) => idx + 1).map((d) => {
                            const active = selectedDays.includes(d);
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => toggleDayInMonth(d)}
                                className={`rounded-lg py-1.5 text-xs font-bold transition-all ${
                                  active
                                    ? "bg-blue-600 text-white"
                                    : "border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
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
                        <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                          Ngày cố định hàng tháng (1–31)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={fixedDay}
                          onChange={(e) =>
                            setFixedDay(Math.min(Math.max(parseInt(e.target.value, 10) || 1, 1), 31))
                          }
                          className="w-28 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center text-sm font-bold outline-none dark:border-zinc-700 dark:bg-zinc-800"
                        />
                      </div>
                    )}

                    {repeatMode === "BY_COUNT" && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                          Khoảng cách giữa các kỳ
                        </label>
                        <select
                          value={intervalUnit}
                          onChange={(e) => setIntervalUnit(e.target.value as RepeatIntervalUnit)}
                          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium outline-none dark:border-zinc-700 dark:bg-zinc-800"
                        >
                          <option value="MONTH">Mỗi tháng 1 lần</option>
                          <option value="BIWEEKLY">2 tuần 1 lần</option>
                          <option value="WEEK">Mỗi tuần 1 lần</option>
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                        Số kỳ
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={2}
                          max={120}
                          value={repeatCount}
                          onChange={(e) => setRepeatCount(e.target.value)}
                          className="w-24 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center text-sm font-bold outline-none dark:border-zinc-700 dark:bg-zinc-800"
                        />
                        {[3, 6, 12, 24].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRepeatCount(String(preset))}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                              repeatCount === String(preset)
                                ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300"
                                : "border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800"
                            }`}
                          >
                            {preset} kỳ
                          </button>
                        ))}
                      </div>
                    </div>

                    {previewDates.length > 0 && (
                      <div className="space-y-1 rounded-xl border border-blue-200 bg-blue-50/80 p-2.5 text-xs text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200">
                        <p className="font-bold">
                          Sẽ tạo khoản trả góp {previewDates.length} kỳ
                          {(() => {
                            const minor = parseAmountToMinor(amount, currency);
                            return amount && minor !== null
                              ? ` • Tổng: ${formatMoney(minor * previewDates.length, currency)}`
                              : "";
                          })()}
                        </p>
                        <p className="text-[11px] text-blue-700 dark:text-blue-300">
                          {previewDates
                            .slice(0, 3)
                            .map((d, i) => `Kỳ ${i + 1}: ${formatDateDDMMYYYY(d)}`)
                            .join(" • ")}
                          {previewDates.length > 3 &&
                            ` … → kỳ cuối ${formatDateDDMMYYYY(previewDates[previewDates.length - 1])}`}
                        </p>
                        <p className="text-[11px] text-blue-700 dark:text-blue-300">
                          Lưu thành khoản định kỳ có {previewDates.length} kỳ (hiện trong tab “Khoản định kỳ” và
                          được tính vào dự báo).
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </details>

          {error && error !== ACCOUNT_ERROR && (
            <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? (
              "Đang lưu..."
            ) : (
              <>
                <Check className="h-4 w-4" /> {isRepeating ? "Lưu khoản trả góp" : "Lưu giao dịch"}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
