"use client";

import React, { useState, useEffect } from "react";
import { X, Check, TrendingUp, TrendingDown } from "lucide-react";
import { FamilyMember } from "./LoginModal";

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
  const [status, setStatus] = useState<"PLANNED" | "COMPLETED">("COMPLETED");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  const [viite, setViite] = useState("");
  const [iban, setIban] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);

  // Khi người dùng đăng nhập thay đổi, tự động gán người chi là người đó
  useEffect(() => {
    if (currentUser) {
      setPayer(currentUser.username);
    }
  }, [currentUser, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !amount) {
      alert("Vui lòng nhập tiêu đề và số tiền");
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
          expectedDate: status === "PLANNED" ? date : undefined,
          actualDate: status === "COMPLETED" ? date : undefined,
          notes,
          viite,
          iban,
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
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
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

          {/* Tài khoản & Trạng thái */}
          <div className="grid grid-cols-2 gap-3">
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
                Trạng thái
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "PLANNED" | "COMPLETED")}
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="COMPLETED">Đã thanh toán / Đã nhận</option>
                <option value="PLANNED">Dự kiến trong tương lai</option>
              </select>
            </div>
          </div>

          {/* Ngày thực hiện hoặc Ngày hẹn tới hạn */}
          <div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
              {status === "COMPLETED" ? "Ngày thực hiện" : "Ngày dự thu / dự chi (Hạn chót)"}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-4 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Nút bật tiện ích Phần Lan (Viite / Barcode) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            >
              {showAdvanced ? "▲ Ẩn chi tiết hóa đơn Phần Lan" : "▼ Thêm số tham chiếu Viite / IBAN (Hóa đơn Phần Lan)"}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3 p-3 bg-zinc-50 dark:bg-zinc-800/60 rounded-2xl border border-zinc-200 dark:border-zinc-700 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Số tham chiếu (Viitenumero)</label>
                  <input
                    type="text"
                    value={viite}
                    onChange={(e) => setViite(e.target.value)}
                    placeholder="VD: 1 30107 28199 41280"
                    className="w-full px-3 py-1.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Số tài khoản nhận (IBAN)</label>
                  <input
                    type="text"
                    value={iban}
                    onChange={(e) => setIban(e.target.value)}
                    placeholder="FI..."
                    className="w-full px-3 py-1.5 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none font-mono"
                  />
                </div>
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
              placeholder="VD: Trả nợ tháng 1, đóng góp gia đình..."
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
