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
import { ConfirmDialog } from "./ConfirmDialog";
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
  onOpenAddMember?: () => void;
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
  onOpenAddMember,
}) => {
  const isOwner = currentUserRole === "OWNER";
  const [section, setSection] = useState<"wallets" | "settings">("wallets");
  const [error, setError] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editBalance, setEditBalance] = useState("");
  const [showAllAccounts, setShowAllAccounts] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<Account | null>(null);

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

  const handleDelete = (acc: Account) => {
    setError("");
    setPendingDelete(acc);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const acc = pendingDelete;
    if (onDeleteAccount) {
      await onDeleteAccount(acc.id, acc.name);
    } else {
      let res: Response;
      try {
        res = await fetch(`/api/accounts/${acc.id}`, { method: "DELETE" });
      } catch {
        throw new Error("Không kết nối được máy chủ, vui lòng thử lại.");
      }
      let data: { success?: boolean; error?: string };
      try {
        data = await res.json();
      } catch {
        throw new Error("Máy chủ trả về dữ liệu không hợp lệ, vui lòng thử lại.");
      }
      if (!data.success) {
        throw new Error(data.error || "Có lỗi xảy ra khi lưu trữ ví");
      }
      onRefresh();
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

          <div className="flex flex-wrap items-center gap-2">
            {selectedOwner !== "ALL" && (
              <button
                type="button"
                onClick={() => setShowAllAccounts(!showAllAccounts)}
                className="min-h-11 rounded-xl border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {showAllAccounts ? "Chỉ xem ví của tôi" : "Xem tất cả tài khoản"}
              </button>
            )}

            {/* Nút Thêm tài khoản mới */}
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-95"
            >
              <PlusCircle className="h-4 w-4" />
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
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
                <CreditCard className="h-4 w-4 text-blue-600" />
                Thêm tài khoản ngân hàng hoặc ví mới
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="Đóng form thêm tài khoản"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Tên tài khoản / Ngân hàng
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Nordea - Uy, OP - Huệ, Ví Momo..."
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-semibold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Thuộc sở hữu của ai?
                </label>
                <select
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-medium outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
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
                <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Loại tiền tệ
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
                >
                  <option value="EUR">EUR (€) - Phần Lan / Châu Âu</option>
                  <option value="VND">VND (₫) - Việt Nam</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Số dư hiện tại
                </label>
                <AmountInput
                  value={currentBalance}
                  onChange={setCurrentBalance}
                  currency={currency}
                  placeholder="0.00 hoặc 100+50"
                  inputClassName="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Số tài khoản / IBAN (Tùy chọn)
                </label>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="VD: FI... hoặc 12345678"
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 font-mono text-base outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700"
            >
              {creating ? "Đang tạo..." : <><Check className="h-4 w-4" /> Lưu tài khoản</>}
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-base font-bold text-zinc-900 dark:text-zinc-100">
                      <CreditCard className="h-4 w-4 shrink-0 text-blue-500" />
                      <span className="truncate">{acc.name}</span>
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {ownerMember
                          ? `${ownerMember.avatar} ${ownerMember.name}`
                          : acc.ownerArchived
                            ? `${acc.ownerName || acc.owner} (đã lưu trữ)`
                            : acc.owner
                              ? `Ví: ${acc.owner}`
                              : "Ví chung"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(acc)}
                        title={`Lưu trữ ví ${acc.name}`}
                        aria-label={`Lưu trữ ví ${acc.name}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {acc.accountNumber && (
                    <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      STK: {acc.accountNumber}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="flex flex-wrap items-start gap-2">
                      <AmountInput
                        value={editBalance}
                        onChange={setEditBalance}
                        currency={acc.currency}
                        placeholder="Số dư thực tế..."
                        className="min-w-[160px] flex-1"
                        inputClassName="min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateBalance(acc.id)}
                        aria-label="Lưu số dư đối soát"
                        title="Lưu số dư đối soát"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAccountId(null)}
                        className="flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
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
                        type="button"
                        onClick={() => {
                          setEditingAccountId(acc.id);
                          setEditBalance(acc.currentBalance.toString());
                        }}
                        className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-900 dark:bg-zinc-900 dark:text-blue-300 dark:hover:bg-blue-950/40"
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

          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Tỷ giá quy đổi (1 EUR = bao nhiêu VND)
              </label>
              <AmountInput
                required
                value={eurVndRate}
                onChange={setEurVndRate}
                currency="VND"
                placeholder="27000"
                inputClassName="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Ngưỡng cảnh báo số dư an toàn tối thiểu (€)
              </label>
              <AmountInput
                required
                value={warningThreshold}
                onChange={setWarningThreshold}
                currency="EUR"
                placeholder="200"
                inputClassName="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-base font-bold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-11 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700"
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
          onOpenAddMember={onOpenAddMember}
        />
      )}
      </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Lưu trữ ví "${pendingDelete?.name ?? ""}"?`}
        description="Ví sẽ không còn trong danh sách và dự báo. Các giao dịch đã ghi vẫn được giữ trong lịch sử."
        confirmLabel="Lưu trữ ví"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
};
