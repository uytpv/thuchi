"use client";

import React, { useEffect, useState } from "react";
import { X, Check, TrendingUp, TrendingDown, ArrowRightLeft, History, AlertTriangle } from "lucide-react";
import { FamilyMember } from "./LoginModal";
import { getLocalTodayISO, isoToDDMMYYYY, ddmmyyyyToISO } from "@/lib/schedule";
import { evaluateAmountExpression } from "@/lib/money";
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
  onSuccess: () => void | Promise<void>;
}

const TYPE_OPTIONS = [
  { value: "EXPENSE", label: "Khoản chi", icon: TrendingDown },
  { value: "INCOME", label: "Khoản thu", icon: TrendingUp },
  { value: "TRANSFER", label: "Chuyển tiền", icon: ArrowRightLeft },
];

const FIELD_CLASS =
  "min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-base font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm";
const LABEL_CLASS = "mb-1.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300";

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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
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
    // "Gia đình chung" được lưu là null nên DTO trả về chuỗi rỗng.
    // Phải giữ đúng lựa chọn này, không tự đổi sang thành viên đầu tiên.
    setPayer(transaction.payer || "chung");
    setBeneficiary(transaction.beneficiary || "chung");
    setStatus(transaction.status === "COMPLETED" ? "COMPLETED" : "PLANNED");
    const iso =
      transaction.status === "COMPLETED"
        ? transaction.actualDate || transaction.expectedDate || getLocalTodayISO()
        : transaction.expectedDate || getLocalTodayISO();
    setDateIso(iso);
    setDateDisplay(isoToDDMMYYYY(iso));
    setNotes(transaction.notes ?? "");
    setError("");
  }, [transaction, accounts]);

  // Tải lịch sử chỉnh sửa mỗi lần mở một giao dịch (kể cả mở lại cùng giao dịch sau khi sửa).
  const transactionId = transaction?.id ?? null;
  useEffect(() => {
    if (!transactionId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- dọn lịch sử khi đóng form sửa
      setAudits([]);
      setAuditLoading(false);
      return;
    }
    setAudits([]);
    setAuditLoading(true);
    setShowHistory(false);

    let cancelled = false;
    fetch(`/api/transactions/${transactionId}/audit`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success) setAudits(data.data ?? []);
      })
      .catch(() => null)
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [transactionId]);

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(Boolean(transaction), onClose, loading);

  if (!transaction) return null;

  const handleDateTextChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d/]/g, "").slice(0, 10);
    setDateDisplay(cleaned);
    const iso = ddmmyyyyToISO(cleaned);
    if (iso) setDateIso(iso);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!title.trim()) {
      setError("Vui lòng nhập nội dung giao dịch");
      return;
    }
    const parsed = evaluateAmountExpression(amount);
    if (parsed === null || parsed <= 0) {
      setError("Số tiền không hợp lệ");
      return;
    }
    const validIso = ddmmyyyyToISO(dateDisplay) || dateIso;
    if (!validIso) {
      setError("Ngày không hợp lệ theo định dạng dd/mm/yyyy");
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
          toAmount:
            type === "TRANSFER" &&
            accounts.find((a) => a.id === accountId)?.currency !==
              accounts.find((a) => a.id === toAccountId)?.currency &&
            toAmount !== ""
              ? evaluateAmountExpression(toAmount)
              : undefined,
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
        await onSuccess();
        onClose();
      } else {
        setError(data.error || "Có lỗi xảy ra khi lưu giao dịch");
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  const filteredCategories = categories.filter((c) => c.type === type);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => {
        if (!loading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Sửa giao dịch"
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
              Sửa giao dịch
            </h2>
            {transaction.scheduledItemId && (
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Thuộc kỳ định kỳ {transaction.occurrenceDate ? isoToDDMMYYYY(transaction.occurrenceDate) : ""}
              </p>
            )}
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
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6"
        >
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-800">
            {TYPE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = type === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  aria-pressed={active}
                  className={`flex min-h-12 items-center justify-center gap-1 rounded-xl px-1 py-2 text-sm font-bold transition-all ${
                    active
                      ? opt.value === "INCOME"
                        ? "bg-emerald-600 text-white shadow-md"
                        : opt.value === "TRANSFER"
                        ? "bg-blue-600 text-white shadow-md"
                        : "bg-red-600 text-white shadow-md"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" /> {opt.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className={LABEL_CLASS}>Số tiền</label>
            <div className="flex items-start gap-2">
              <AmountInput
                required
                value={amount}
                onChange={setAmount}
                currency={currency}
                placeholder="15 hoặc 10x2"
                className="min-w-0 flex-1"
                inputClassName="min-h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base font-bold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                aria-label="Loại tiền"
                className="min-h-11 shrink-0 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-base font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="CAD">CAD (CA$)</option>
                <option value="VND">VND (₫)</option>
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Nội dung giao dịch</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-11 w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>
                {type === "INCOME" ? "Ai nhận tiền?" : "Ai trả tiền?"}
              </label>
              <select
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                className={FIELD_CLASS}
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
              <label className={LABEL_CLASS}>Chi cho ai / Mục đích</label>
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className={FIELD_CLASS}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>{type === "TRANSFER" ? "Từ ví" : "Tài khoản"}</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className={FIELD_CLASS}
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
                <label className={LABEL_CLASS}>Đến ví</label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className={FIELD_CLASS}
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
                <label className={LABEL_CLASS}>Danh mục</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={FIELD_CLASS}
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

          {type === "TRANSFER" && (() => {
            const sourceAcc = accounts.find((a) => a.id === accountId);
            const destAcc = accounts.find((a) => a.id === toAccountId);
            if (!sourceAcc || !destAcc || sourceAcc.currency === destAcc.currency) return null;
            return (
              <div>
                <label className={LABEL_CLASS}>
                  Số tiền nhận ở ví đích ({destAcc.currency})
                </label>
                <AmountInput
                  value={toAmount}
                  onChange={setToAmount}
                  currency={destAcc.currency}
                  placeholder="Để trống = tự quy đổi theo tỷ giá nhà"
                  inputClassName="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
                />
              </div>
            );
          })()}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>Trạng thái</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="COMPLETED">Đã thực hiện</option>
                <option value="PLANNED">Dự kiến</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>
                {status === "COMPLETED" ? "Ngày thực hiện" : "Ngày dự kiến"}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={dateDisplay}
                onChange={(e) => handleDateTextChange(e.target.value)}
                placeholder="dd/mm/yyyy"
                className={FIELD_CLASS}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Ghi chú</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:text-sm"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-expanded={showHistory}
              className="flex min-h-11 w-full items-center justify-between gap-2 bg-zinc-50 px-3.5 py-2.5 text-left dark:bg-zinc-800/60"
            >
              <span className="flex items-center gap-2 text-sm font-bold text-zinc-700 dark:text-zinc-300">
                <History className="h-4 w-4 shrink-0" /> Lịch sử chỉnh sửa{" "}
                {auditLoading ? "(đang tải…)" : `(${audits.length})`}
              </span>
              <span className="shrink-0 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {showHistory ? "Ẩn" : "Xem"}
              </span>
            </button>
            {showHistory && (
              <div className="max-h-40 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
                {audits.length === 0 && (
                  <p className="px-3.5 py-3 text-xs leading-relaxed text-zinc-500">
                    {auditLoading
                      ? "Đang tải lịch sử…"
                      : "Chưa có lịch sử (giao dịch cũ trước khi bật nhật ký)."}
                  </p>
                )}
                {audits.map((a) => (
                  <div key={a.id} className="px-3.5 py-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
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

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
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
              className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-base font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 sm:min-h-11 sm:text-sm"
            >
              <Check className="h-4 w-4" />
              {loading ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
