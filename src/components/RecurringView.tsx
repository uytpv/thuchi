"use client";

import React, { useState } from "react";
import {
  Calendar,
  PlusCircle,
  TrendingDown,
  TrendingUp,
  Clock,
  Trash2,
  X,
  Check,
} from "lucide-react";
import { FamilyMember } from "./LoginModal";
import { AmountInput } from "./AmountInput";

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
  payerName?: string;
  beneficiary: string;
  frequency: string;
  dueDay?: number;
  secondDueDay?: number;
  notes?: string;
  active: boolean;
  account?: Account;
}

interface RecurringViewProps {
  rules: RecurringRule[];
  accounts: Account[];
  categories: Category[];
  members: FamilyMember[];
  selectedOwner: string;
  onRefresh: () => void;
  onDeleteRule?: (id: string, title: string) => Promise<void>;
}

export const RecurringView: React.FC<RecurringViewProps> = ({
  rules,
  accounts,
  members,
  selectedOwner,
  onRefresh,
  onDeleteRule,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);

  // Form states
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("INCOME");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<"MONTHLY" | "TWICE_MONTHLY" | "WEEKLY">("TWICE_MONTHLY");
  const [dueDay, setDueDay] = useState("5");
  const [secondDueDay, setSecondDueDay] = useState("20");
  const [payer, setPayer] = useState(selectedOwner !== "ALL" ? selectedOwner : members[0]?.username || "uy");
  const [beneficiary, setBeneficiary] = useState("chung");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  const formatCurrency = (amount: number, currency: string = "EUR") => {
    const isVnd = currency === "VND";
    return new Intl.NumberFormat(isVnd ? "vi-VN" : "fi-FI", {
      style: "currency",
      currency: isVnd ? "VND" : "EUR",
      maximumFractionDigits: isVnd ? 0 : 2,
    }).format(amount);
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
          frequency,
          dueDay: parseInt(dueDay, 10),
          secondDueDay: frequency === "TWICE_MONTHLY" ? parseInt(secondDueDay, 10) : undefined,
          payer,
          beneficiary,
          accountId,
          notes,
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
            Các khoản thu chi định kỳ ({rules.length})
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Quản lý lương 2 kỳ (ngày 5 & 20), doanh thu quán, tiền nhà, tiền điện... để tự động dự báo dòng tiền 7, 15, 30 ngày.
          </p>
        </div>

        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-blue-500/20 transition-all"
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
          <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
            <h3 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Tạo khoản định kỳ mới (Lương 2 kỳ, tiền nhà, trả góp, mặt bằng...)
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Chọn Loại: Thu hoặc Chi */}
          <div className="grid grid-cols-2 gap-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-2xl max-w-sm">
            <button
              type="button"
              onClick={() => setType("INCOME")}
              className={`flex items-center justify-center gap-2 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all ${
                type === "INCOME"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <TrendingUp className="w-4 h-4" /> Khoản thu định kỳ (+)
            </button>
            <button
              type="button"
              onClick={() => setType("EXPENSE")}
              className={`flex items-center justify-center gap-2 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all ${
                type === "EXPENSE"
                  ? "bg-red-600 text-white shadow-md shadow-red-500/20"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              <TrendingDown className="w-4 h-4" /> Khoản chi định kỳ (-)
            </button>
          </div>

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
                placeholder={type === "INCOME" ? "VD: Lương công ty, Wolt..." : "VD: Tiền nhà Hel, Tiền điện, Mặt bằng..."}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Số tiền mỗi kỳ (€)
              </label>
              <AmountInput
                required
                value={amount}
                onChange={setAmount}
                currency="EUR"
                placeholder="1014 hoặc 1000+14"
                inputClassName="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Chu kỳ lặp lại
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as typeof frequency)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="TWICE_MONTHLY">2 lần / tháng (VD: Ngày 5 và 20)</option>
                <option value="MONTHLY">1 lần / tháng (Cố định 1 ngày)</option>
                <option value="WEEKLY">Hàng tuần</option>
              </select>
            </div>
          </div>

          {/* Cài đặt ngày nhận tiền / thanh toán linh hoạt */}
          <div className="p-4 bg-zinc-50 dark:bg-zinc-800/60 rounded-2xl border border-zinc-200 dark:border-zinc-700">
            <span className="block text-xs font-bold text-blue-600 dark:text-blue-400 mb-2">
              {type === "INCOME" ? "Kỳ nhận tiền trong tháng:" : "Kỳ thanh toán trong tháng:"}
            </span>

            {frequency === "TWICE_MONTHLY" ? (
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Kỳ 1 (Ngày trong tháng)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    placeholder="VD: 5"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm font-bold text-center outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Kỳ 2 (Ngày trong tháng)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={secondDueDay}
                    onChange={(e) => setSecondDueDay(e.target.value)}
                    placeholder="VD: 20"
                    className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm font-bold text-center outline-none"
                  />
                </div>
              </div>
            ) : frequency === "MONTHLY" ? (
              <div className="max-w-xs">
                <label className="block text-xs font-medium text-zinc-500 mb-1">
                  {type === "INCOME" ? "Ngày nhận tiền hàng tháng (1 - 31)" : "Hạn thanh toán hàng tháng (1 - 31)"}
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  placeholder="VD: 5"
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
                />
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                Lặp lại vào đầu mỗi tuần (Thứ Hai).
              </p>
            )}
          </div>

          {/* Chọn thành viên phụ trách & dành cho ai từ danh sách User */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                {type === "INCOME" ? "Ai nhận tiền?" : "Ai phụ trách chi?"}
              </label>
              <select
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.username}>
                    {m.avatar} {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Dành cho ai?
              </label>
              <select
                value={beneficiary}
                onChange={(e) => setBeneficiary(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500"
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
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Tài khoản ghi có / trích tiền
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
              Ghi chú thêm
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="VD: Lương nhận 2 kỳ mỗi tháng, trả nợ tháng 2 đến tháng 5..."
              className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
          >
            {loading ? "Đang lưu..." : <><Check className="w-4 h-4" /> Lưu khoản định kỳ</>}
          </button>
        </form>
      )}

      {/* Danh sách các quy tắc định kỳ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredRules.map((r) => {
          const isExpense = r.type === "EXPENSE";
          const payerMember = members.find(
            (m) => m.username.toLowerCase() === r.payer.toLowerCase()
          );

          let scheduleText = `Hàng tháng ngày ${r.dueDay}`;
          if (r.frequency === "TWICE_MONTHLY") {
            scheduleText = `Ngày ${r.dueDay} & ngày ${r.secondDueDay || 20} hàng tháng (2 kỳ)`;
          } else if (r.frequency === "WEEKLY") {
            scheduleText = "Hàng tuần";
          }

          return (
            <div
              key={r.id}
              className={`bg-white dark:bg-zinc-900 border rounded-3xl p-5 shadow-sm space-y-3 relative group ${
                r.active
                  ? "border-zinc-200 dark:border-zinc-800"
                  : "border-amber-200 bg-amber-50/30 dark:border-amber-900/50 dark:bg-amber-950/10"
              }`}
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
                    <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex flex-wrap items-center gap-2">
                      {r.title}
                      {!r.active && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          Tạm dừng · không tính dự báo
                        </span>
                      )}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-zinc-500 mt-0.5">
                      <span className="flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                        <Clock className="w-3.5 h-3.5" /> {scheduleText}
                      </span>
                      <span>• {r.account?.name || "Tài khoản"}</span>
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
                      {payerMember
                        ? `${payerMember.avatar} ${payerMember.name}`
                        : r.payerName
                          ? `${r.payerName} (đã lưu trữ)`
                          : r.payer}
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
            </div>
          );
        })}
      </div>
    </div>
  );
};
