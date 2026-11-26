"use client";

import React, { useState } from "react";
import {
  Calendar,
  PlusCircle,
  TrendingDown,
  TrendingUp,
  Clock,
  Trash2,
  Copy,
  Check,
} from "lucide-react";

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

interface RecurringRule {
  id: string;
  title: string;
  type: string;
  amount: number;
  currency: string;
  payer: string;
  beneficiary: string;
  frequency: string;
  dueDay?: number;
  notes?: string;
  iban?: string;
  viite?: string;
  virtualBarcode?: string;
  active: boolean;
  account?: Account;
}

interface RecurringViewProps {
  rules: RecurringRule[];
  accounts: Account[];
  categories: Category[];
  selectedOwner: string;
  onRefresh: () => void;
  onDeleteRule?: (id: string, title: string) => Promise<void>;
}

export const RecurringView: React.FC<RecurringViewProps> = ({
  rules,
  accounts,
  categories,
  selectedOwner,
  onRefresh,
  onDeleteRule,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [amount, setAmount] = useState("");
  const [payer, setPayer] = useState("uy");
  const [beneficiary, setBeneficiary] = useState("chung");
  const [dueDay, setDueDay] = useState("5");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [iban, setIban] = useState("");
  const [viite, setViite] = useState("");
  const [loading, setLoading] = useState(false);

  const formatCurrency = (amount: number, currency: string = "EUR") => {
    return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(amount);
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !amount) {
      alert("Vui lòng điền tiêu đề và số tiền");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          type,
          amount,
          currency: "EUR",
          payer,
          beneficiary,
          dueDay: parseInt(dueDay, 10),
          accountId,
          notes,
          iban,
          viite,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddForm(false);
        setTitle("");
        setAmount("");
        setNotes("");
        onRefresh();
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

  const handleDelete = async (r: RecurringRule) => {
    const confirmed = confirm(
      `⚠️ Bạn có chắc muốn xóa khoản định kỳ "${r.title}" không?\n\nCác khoản dự kiến trong tương lai do quy tắc này tạo ra cũng sẽ bị xóa theo.`
    );
    if (!confirmed) return;

    try {
      if (onDeleteRule) {
        await onDeleteRule(r.id, r.title);
      } else {
        const res = await fetch(`/api/recurring/${r.id}`, { method: "DELETE" });
        const data = await res.json();
        if (data.success) {
          onRefresh();
        } else {
          alert(data.error || "Có lỗi xảy ra");
        }
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi xóa khoản định kỳ");
    }
  };

  const filteredRules = rules.filter((r) => {
    if (selectedOwner === "ALL") return true;
    const target = selectedOwner.toLowerCase();
    return r.payer.toLowerCase() === target || r.beneficiary.toLowerCase() === target;
  });

  return (
    <div className="space-y-6">
      {/* Tiêu đề & Nút thêm */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            Các khoản thu chi định kỳ & Trả góp nợ
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Hệ thống tự động dùng các khoản này để dự báo dòng tiền chính xác cho 7, 15, 30 ngày tới.
          </p>
        </div>

        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-blue-500/20 transition-all"
        >
          <PlusCircle className="w-4 h-4" />
          {showAddForm ? "Đóng form" : "Thêm khoản định kỳ"}
        </button>
      </div>

      {/* Form thêm khoản định kỳ */}
      {showAddForm && (
        <form
          onSubmit={handleAddRule}
          className="bg-white dark:bg-zinc-900 border-2 border-blue-500/30 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4 animate-fadeIn"
        >
          <h3 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
            Tạo khoản lặp lại mới (Tiền nhà, điện, bảo hiểm, trả góp...)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Tên khoản
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Tiền nhà Hel, Bảo hiểm xe..."
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Loại
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as "EXPENSE" | "INCOME")}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              >
                <option value="EXPENSE">Chi định kỳ (-)</option>
                <option value="INCOME">Thu định kỳ (+)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Số tiền (€)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Ngày tới hạn hàng tháng
              </label>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="Ngày (1-31)"
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Ai phụ trách?
              </label>
              <input
                type="text"
                required
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                placeholder="uy, hue, quan, con..."
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Dành cho ai?
              </label>
              <input
                type="text"
                required
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                placeholder="chung, uy, hue, con..."
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Tài khoản trích tiền
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Số tham chiếu (Viite Phần Lan nếu có)
              </label>
              <input
                type="text"
                value={viite}
                onChange={(e) => setViite(e.target.value)}
                placeholder="Số tham chiếu thanh toán"
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Ghi chú / Lộ trình trả góp
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="VD: Trả góp tháng 2 đến tháng 5..."
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm transition-all"
          >
            {loading ? "Đang lưu..." : "Lưu khoản định kỳ"}
          </button>
        </form>
      )}

      {/* Danh sách các quy tắc định kỳ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredRules.map((r) => {
          const isExpense = r.type === "EXPENSE";
          return (
            <div
              key={r.id}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 shadow-sm space-y-3 relative group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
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

                  <div>
                    <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50">
                      {r.title}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-zinc-500 mt-0.5">
                      <span className="flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                        <Clock className="w-3.5 h-3.5" /> Hàng tháng ngày {r.dueDay}
                      </span>
                      <span>• {r.account?.name || "Tài khoản chung"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <div className="text-right">
                    <span
                      className={`font-black text-base sm:text-lg ${
                        isExpense
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {isExpense ? "-" : "+"}
                      {formatCurrency(r.amount, r.currency)}
                    </span>
                    <div className="text-[11px] text-zinc-400 font-medium">
                      Bởi: {r.payer}
                    </div>
                  </div>

                  {/* Nút Xóa quy tắc định kỳ */}
                  <button
                    onClick={() => handleDelete(r)}
                    title={`Xóa khoản định kỳ "${r.title}"`}
                    className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {r.notes && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-800/60 p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800">
                  {r.notes}
                </p>
              )}

              {/* Thông tin viite nếu có */}
              {r.viite && (
                <div className="flex items-center justify-between text-xs bg-zinc-50 dark:bg-zinc-800/80 px-3 py-2 rounded-xl font-mono text-zinc-600 dark:text-zinc-300">
                  <span>Viite: {r.viite}</span>
                  <button
                    onClick={() => handleCopy(r.viite!, `rule-${r.id}`)}
                    className="text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline text-[11px]"
                  >
                    {copiedId === `rule-${r.id}` ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
