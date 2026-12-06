"use client";

import React, { useEffect, useState } from "react";
import { X, Check, TrendingUp, TrendingDown, ArrowRightLeft, History } from "lucide-react";
import { FamilyMember } from "./LoginModal";
import { getLocalTodayISO, isoToDDMMYYYY, ddmmyyyyToISO } from "@/lib/schedule";
import { evaluateAmountExpression, formatMoney, isAmountExpression, parseAmountToMinor } from "@/lib/money";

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

export interface EditableTransaction {
  id: string;
  title: string;
  type: string;
  amount: number;
  currency: string;
  accountId?: string | null;
  toAccountId?: string | null;
  toAmount?: number | null;
  categoryId?: string | null;
  payer: string;
  beneficiary: string;
  expectedDate?: string | null;
  actualDate?: string | null;
  status: string;
  notes?: string | null;
  scheduledItemId?: string | null;
  occurrenceDate?: string | null;
}

interface AuditEntry {
  id: string;
  action: string;
  note: string | null;
  actorName: string;
  createdAt: string;
}

interface EditTransactionModalProps {
  transaction: EditableTransaction | null;
  accounts: Account[];
  categories: Category[];
  members: FamilyMember[];
  onClose: () => void;
  onSuccess: () => void;
}

const TYPE_OPTIONS = [
  { value: "EXPENSE", label: "Khoản chi", icon: TrendingDown },
  { value: "INCOME", label: "Khoản thu", icon: TrendingUp },
  { value: "TRANSFER", label: "Chuyển tiền", icon: ArrowRightLeft },
];

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  transaction,
  accounts,
  categories,
  members,
  onClose,
  onSuccess,
}) => {
  const [type, setType] = useState("EXPENSE");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [toAmount, setToAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [payer, setPayer] = useState("");
  const [beneficiary, setBeneficiary] = useState("chung");
  const [status, setStatus] = useState("COMPLETED");
  const [dateIso, setDateIso] = useState(() => getLocalTodayISO());
  const [dateDisplay, setDateDisplay] = useState(() => isoToDDMMYYYY(getLocalTodayISO()));
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    if (!transaction) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp dữ liệu giao dịch khi mở form sửa
    setType(transaction.type);
    setTitle(transaction.title);
    setAmount(String(transaction.amount));
    setCurrency(transaction.currency || "EUR");
    setAccountId(transaction.accountId ?? accounts[0]?.id ?? "");
    setToAccountId(transaction.toAccountId ?? "");
    setToAmount(transaction.toAmount != null ? String(transaction.toAmount) : "");
    setCategoryId(transaction.categoryId ?? "");
    setPayer(transaction.payer || members[0]?.username || "");
    setBeneficiary(transaction.beneficiary || "chung");
    setStatus(transaction.status === "COMPLETED" ? "COMPLETED" : "PLANNED");
    const iso =
      transaction.status === "COMPLETED"
        ? transaction.actualDate || transaction.expectedDate || getLocalTodayISO()
        : transaction.expectedDate || getLocalTodayISO();
    setDateIso(iso);
    setDateDisplay(isoToDDMMYYYY(iso));
    setNotes(transaction.notes ?? "");
    setAudits([]);
    setShowHistory(false);

    let cancelled = false;
    fetch(`/api/transactions/${transaction.id}/audit`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success) setAudits(data.data ?? []);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [transaction, accounts, members]);

  if (!transaction) return null;

  const handleDateTextChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d/]/g, "").slice(0, 10);
    setDateDisplay(cleaned);
    const iso = ddmmyyyyToISO(cleaned);
    if (iso) setDateIso(iso);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert("Vui lòng nhập nội dung giao dịch");
      return;
    }
    const parsed = evaluateAmountExpression(amount);
    if (parsed === null || parsed <= 0) {
      alert("Số tiền không hợp lệ");
      return;
    }
    const validIso = ddmmyyyyToISO(dateDisplay) || dateIso;
    if (!validIso) {
      alert("Ngày không hợp lệ theo định dạng dd/mm/yyyy");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/transactions/${transaction.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          type,
          amount: parsed,
          currency,
          accountId: accountId || null,
          toAccountId: type === "TRANSFER" ? toAccountId || null : null,
          toAmount: type === "TRANSFER" && toAmount !== "" ? evaluateAmountExpression(toAmount) : undefined,
          categoryId: categoryId || null,
          payer,
          beneficiary,
          status,
          expectedDate: status === "COMPLETED" ? undefined : validIso,
          actualDate: status === "COMPLETED" ? validIso : null,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        onSuccess();
        onClose();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch {
      alert("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  };

  const filteredCategories = categories.filter((c) => c.type === type);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl w-full max-w-lg shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-base sm:text-lg text-zinc-900 dark:text-zinc-50">Sửa giao dịch</h2>
            {transaction.scheduledItemId && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Thuộc kỳ định kỳ {transaction.occurrenceDate ? isoToDDMMYYYY(transaction.occurrenceDate) : ""}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-3 gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-2xl">
            {TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = type === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all ${
                    active
                      ? opt.value === "INCOME"
                        ? "bg-emerald-600 text-white shadow-md"
                        : opt.value === "TRANSFER"
                        ? "bg-blue-600 text-white shadow-md"
                        : "bg-red-600 text-white shadow-md"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {opt.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Số tiền</label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.,+\-*/()×÷\s]/g, ""))}
                placeholder="15 hoặc 10+5"
                className="flex-1 px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-lg font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="px-3 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-sm font-semibold text-zinc-900 dark:text-zinc-50 outline-none"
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

          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
              Nội dung giao dịch
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-sm text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                {type === "INCOME" ? "Ai nhận tiền?" : "Ai trả tiền?"}
              </label>
              <select
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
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
                Chi cho ai / Mục đích
              </label>
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                {type === "TRANSFER" ? "Từ ví" : "Tài khoản"}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
              >
                <option value="">Không gắn ví</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>
            {type === "TRANSFER" ? (
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Đến ví</label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
                >
                  <option value="">Chọn ví đích</option>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Danh mục</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
                >
                  <option value="">Không chọn</option>
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {type === "TRANSFER" && (
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                Số tiền nhận ở ví đích (nếu khác tiền tệ)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={toAmount}
                onChange={(e) => setToAmount(e.target.value.replace(/[^\d.,+\-*/()×÷\s]/g, ""))}
                placeholder="Để trống = tự quy đổi"
                className="w-full px-4 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm text-zinc-900 dark:text-zinc-50 outline-none"
              />
              {isAmountExpression(toAmount) &&
                (() => {
                  const minor = parseAmountToMinor(toAmount, accounts.find((a) => a.id === toAccountId)?.currency ?? currency);
                  return minor !== null ? (
                    <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mt-1">
                      = {formatMoney(minor, accounts.find((a) => a.id === toAccountId)?.currency ?? currency)}
                    </p>
                  ) : (
                    <p className="text-[11px] font-semibold text-red-500 mt-1">
                      Phép tính chưa hợp lệ
                    </p>
                  );
                })()}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Trạng thái</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
              >
                <option value="COMPLETED">Đã thực hiện</option>
                <option value="PLANNED">Dự kiến</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                {status === "COMPLETED" ? "Ngày thực hiện" : "Ngày dự kiến"}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={dateDisplay}
                onChange={(e) => handleDateTextChange(e.target.value)}
                placeholder="dd/mm/yyyy"
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">Ghi chú</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm text-zinc-900 dark:text-zinc-50 outline-none"
            />
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800/60 text-left"
            >
              <span className="flex items-center gap-2 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                <History className="w-3.5 h-3.5" /> Lịch sử chỉnh sửa ({audits.length})
              </span>
              <span className="text-[11px] text-zinc-400">{showHistory ? "Ẩn" : "Xem"}</span>
            </button>
            {showHistory && (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-40 overflow-y-auto">
                {audits.length === 0 && (
                  <p className="px-3.5 py-3 text-[11px] text-zinc-500">Chưa có lịch sử (giao dịch cũ trước khi bật nhật ký).</p>
                )}
                {audits.map((a) => (
                  <div key={a.id} className="px-3.5 py-2 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">{a.actorName}</span>
                      <span className="text-zinc-400">
                        {new Date(a.createdAt).toLocaleString("vi-VN", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5">{a.note || a.action}</p>
                  </div>
                ))}
              </div>
            )}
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
              className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              {loading ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
