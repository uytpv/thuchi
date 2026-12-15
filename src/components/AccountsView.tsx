"use client";

import React, { useState } from "react";
import {
  CreditCard,
  ArrowRightLeft,
  Check,
  Trash2,
  PlusCircle,
  X,
  Wallet,
  Settings,
  AlertTriangle,
} from "lucide-react";
import { FamilyMember } from "./LoginModal";
import { FamilySettings } from "./FamilySettings";
import { evaluateAmountExpression } from "@/lib/money";
import { AmountInput } from "./AmountInput";

interface Account {
  id: string;
  name: string;
  owner: string;
  ownerName?: string;
  ownerArchived?: boolean;
  currency: string;
  currentBalance: number;
  initialBalance: number;
  accountNumber?: string;
}

interface Setting {
  eurVndRate: number;
  warningThreshold: number;
}

interface AccountsViewProps {
  accounts: Account[];
  members: FamilyMember[];
  selectedOwner: string;
  setting: Setting;
  onRefresh: () => void;
  onDeleteAccount?: (id: string, name: string) => Promise<void>;
  family?: FamilyMember["family"];
  currentUserRole?: string;
  currentUsername?: string;
  currentMemberId?: string;
  onFamilyDeleted?: () => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  members,
  selectedOwner,
  setting,
  onRefresh,
  onDeleteAccount,
  family,
  currentUserRole,
  currentUsername,
  currentMemberId,
  onFamilyDeleted,
}) => {
  const isOwner = currentUserRole === "OWNER";
  const [section, setSection] = useState<"wallets" | "settings">("wallets");
  const [error, setError] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editBalance, setEditBalance] = useState("");
  const [showAllAccounts, setShowAllAccounts] = useState(true);

  // Form states cho thêm tài khoản mới
  const [name, setName] = useState("");
  const [owner, setOwner] = useState(
    selectedOwner !== "ALL" ? selectedOwner : currentUsername || "chung"
  );
  const [currency, setCurrency] = useState("EUR");
  const [currentBalance, setCurrentBalance] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [creating, setCreating] = useState(false);

  // Form states cho cài đặt tỷ giá
  const [eurVndRate, setEurVndRate] = useState(setting.eurVndRate.toString());
  const [warningThreshold, setWarningThreshold] = useState(
    setting.warningThreshold.toString()
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const formatCurrency = (amount: number, currency: string = "EUR") => {
    if (currency === "VND") {
      return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
    }
    return new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" }).format(amount);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name || name.trim() === "") {
      setError("Vui lòng nhập tên ví");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          owner,
          currency,
          currentBalance: evaluateAmountExpression(currentBalance) ?? 0,
          accountNumber,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setName("");
        setCurrentBalance("");
        setAccountNumber("");
        setShowAddForm(false);
        onRefresh();
      } else {
        setError(data.error || "Có lỗi xảy ra khi tạo ví");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateBalance = async (accountId: string) => {
    setError("");
    if (!editBalance) return;
    const value = evaluateAmountExpression(editBalance);
    if (value === null) {
      setError("Số dư không hợp lệ");
      return;
    }
    try {
      const res = await fetch("/api/accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          currentBalance: value,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditingAccountId(null);
        setEditBalance("");
        onRefresh();
      } else {
        setError(data.error || "Có lỗi xảy ra khi cập nhật số dư");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    }
  };

  const handleDelete = async (acc: Account) => {
    setError("");
    const confirmed = confirm(
      `Lưu trữ ví "${acc.name}"?\n\nVí sẽ không còn trong danh sách và dự báo. Các giao dịch đã ghi vẫn được giữ trong lịch sử.`
    );
    if (!confirmed) return;

    try {
      if (onDeleteAccount) {
        await onDeleteAccount(acc.id, acc.name);
      } else {
        const res = await fetch(`/api/accounts/${acc.id}`, { method: "DELETE" });
        const data = await res.json();
        if (data.success) {
          onRefresh();
        } else {
          setError(data.error || "Có lỗi xảy ra khi lưu trữ ví");
        }
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const rate = evaluateAmountExpression(eurVndRate);
    const warning = evaluateAmountExpression(warningThreshold);
    if (rate === null || warning === null) {
      setError("Tỷ giá hoặc ngưỡng cảnh báo không hợp lệ");
      return;
    }
    setSavingSettings(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eurVndRate: rate,
          warningThreshold: warning,
        }),
      });
      const data = await res.json();
      if (data.success) {
        onRefresh();
      } else {
        setError(data.error || "Có lỗi xảy ra khi lưu cài đặt");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    } finally {
      setSavingSettings(false);
    }
  };

  // Lọc tài khoản theo người dùng hoặc hiển thị tất cả
  const filteredAccounts = accounts.filter((acc) => {
    if (showAllAccounts || selectedOwner === "ALL") return true;
    return acc.owner.toLowerCase() === selectedOwner.toLowerCase();
  });

  return (
    <div className="space-y-6">
      {/* Tách rõ hai việc: quản lý ví và cài đặt của nhà. */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200 bg-white p-1.5 dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setSection("wallets")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
            section === "wallets"
              ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
              : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          }`}
        >
          <Wallet className="h-4 w-4" />
          Ví ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => setSection("settings")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
            section === "settings"
              ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
              : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          }`}
        >
          <Settings className="h-4 w-4" />
          Cài đặt nhà
        </button>
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      {section === "wallets" && (
      <>
      {/* HEADER: DANH SÁCH TÀI KHOẢN & NÚT THÊM */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-blue-600" />
              Ví của nhà ({accounts.length})
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Mỗi thẻ ngân hàng, ví Momo hay tiền mặt là một ví. Số dư suy ra từ giao dịch; ô đối
              soát chỉ để sửa sai lệch với app ngân hàng.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {selectedOwner !== "ALL" && (
              <button
                onClick={() => setShowAllAccounts(!showAllAccounts)}
                className="text-xs px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                {showAllAccounts ? "Chỉ xem ví của tôi" : "Xem tất cả tài khoản"}
              </button>
            )}

            {/* Nút Thêm tài khoản mới */}
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-blue-500/20 transition-all whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              {showAddForm ? "Đóng form" : "Thêm tài khoản"}
            </button>
          </div>
        </div>

        {/* FORM THÊM TÀI KHOẢN MỚI */}
        {showAddForm && (
          <form
            onSubmit={handleCreateAccount}
            className="p-5 bg-blue-50/50 dark:bg-zinc-800/60 border-2 border-blue-500/30 rounded-2xl space-y-4 animate-fadeIn"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-600" />
                Thêm tài khoản ngân hàng hoặc ví mới
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                  Tên tài khoản / Ngân hàng
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Nordea - Uy, OP - Huệ, Ví Momo..."
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                  Thuộc sở hữu của ai?
                </label>
                <select
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.username}>
                      {m.avatar} {m.name}
                    </option>
                  ))}
                  <option value="chung">🏠 Quỹ gia đình chung</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                  Loại tiền tệ
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="EUR">EUR (€) - Phần Lan / Châu Âu</option>
                  <option value="VND">VND (₫) - Việt Nam</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                  Số dư hiện tại
                </label>
                <AmountInput
                  value={currentBalance}
                  onChange={setCurrentBalance}
                  currency={currency}
                  placeholder="0.00 hoặc 100+50"
                  inputClassName="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                  Số tài khoản / IBAN (Tùy chọn)
                </label>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="VD: FI... hoặc 12345678"
                  className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
            >
              {creating ? "Đang tạo..." : <><Check className="w-4 h-4" /> Lưu tài khoản</>}
            </button>
          </form>
        )}

        {/* DANH SÁCH THẺ TÀI KHOẢN */}
        {filteredAccounts.length === 0 ? (
          <div className="text-center py-10 text-zinc-400 text-sm border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
            Chưa có tài khoản nào. Hãy bấm nút <strong>&quot;+ Thêm tài khoản&quot;</strong> phía trên để tạo tài khoản đầu tiên.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAccounts.map((acc) => {
              const isEditing = editingAccountId === acc.id;
              const ownerMember = members.find(
                (m) => m.username.toLowerCase() === acc.owner.toLowerCase()
              );

              return (
                <div
                  key={acc.id}
                  className="p-5 border border-zinc-200 dark:border-zinc-800 rounded-2xl bg-zinc-50/50 dark:bg-zinc-800/40 space-y-3 relative group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-blue-500" />
                      {acc.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {ownerMember
                          ? `${ownerMember.avatar} ${ownerMember.name}`
                          : acc.ownerArchived
                            ? `${acc.ownerName || acc.owner} (đã lưu trữ)`
                            : acc.owner
                              ? `Ví: ${acc.owner}`
                              : "Ví chung"}
                      </span>
                      <button
                        onClick={() => handleDelete(acc)}
                        title={`Xóa tài khoản ${acc.name}`}
                        className="p-1 text-zinc-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {acc.accountNumber && (
                    <div className="text-[11px] text-zinc-400 font-mono">
                      STK: {acc.accountNumber}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="flex items-start gap-2">
                      <AmountInput
                        value={editBalance}
                        onChange={setEditBalance}
                        currency={acc.currency}
                        placeholder="Số dư thực tế..."
                        className="flex-1"
                        inputClassName="w-full px-3 py-1.5 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
                      />
                      <button
                        onClick={() => handleUpdateBalance(acc.id)}
                        className="p-2 bg-blue-600 text-white rounded-xl"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingAccountId(null)}
                        className="p-2 text-zinc-400 hover:text-zinc-600"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-baseline justify-between">
                      <div>
                        <div
                          className={`text-xl font-black ${
                            acc.currentBalance < 0
                              ? "text-red-600"
                              : "text-zinc-900 dark:text-zinc-50"
                          }`}
                        >
                          {formatCurrency(acc.currentBalance, acc.currency)}
                        </div>
                        {acc.currency === "VND" && (
                          <div className="text-xs text-zinc-500">
                            ≈ {formatCurrency(acc.currentBalance / setting.eurVndRate, "EUR")}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          setEditingAccountId(acc.id);
                          setEditBalance(acc.currentBalance.toString());
                        }}
                        className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                      >
                        Đối soát / Sửa
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      </>
      )}

      {section === "settings" && (
      <>
      {/* CÀI ĐẶT TỶ GIÁ VÀ HẠN MỨC CẢNH BÁO — chỉ chủ nhà */}
      {isOwner && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
              Cài đặt Tỷ giá EUR/VND & Hạn mức cảnh báo thắt chặt
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Tự động quy đổi tài khoản Việt Nam sang EUR và kích hoạt cảnh báo nguy cơ thiếu hụt.
              Chỉ chủ nhà thay đổi được.
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Tỷ giá quy đổi (1 EUR = bao nhiêu VND)
              </label>
              <AmountInput
                required
                value={eurVndRate}
                onChange={setEurVndRate}
                currency="VND"
                placeholder="27000"
                inputClassName="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
                Ngưỡng cảnh báo số dư an toàn tối thiểu (€)
              </label>
              <AmountInput
                required
                value={warningThreshold}
                onChange={setWarningThreshold}
                currency="EUR"
                placeholder="200"
                inputClassName="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-11 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 transition-all"
              >
                {savingSettings ? "Đang lưu..." : "Lưu cài đặt tỷ giá & cảnh báo"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* THÔNG TIN NHÀ & QUYỀN RIÊNG TƯ */}
      {family && (
        <FamilySettings
          family={family}
          members={members}
          isOwner={isOwner}
          currentUsername={currentUsername}
          currentMemberId={currentMemberId}
          onFamilyNameSaved={onRefresh}
          onMembersChanged={onRefresh}
          onFamilyDeleted={() => onFamilyDeleted?.()}
        />
      )}
      </>
      )}
    </div>
  );
};
