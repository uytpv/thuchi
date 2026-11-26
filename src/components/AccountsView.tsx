"use client";

import React, { useState } from "react";
import {
  CreditCard,
  Building2,
  Wallet,
  ArrowRightLeft,
  Check,
  RefreshCw,
  AlertTriangle,
  Trash2,
} from "lucide-react";

interface Account {
  id: string;
  name: string;
  owner: string;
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
  setting: Setting;
  onRefresh: () => void;
  onDeleteAccount?: (id: string, name: string) => Promise<void>;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  setting,
  onRefresh,
  onDeleteAccount,
}) => {
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editBalance, setEditBalance] = useState("");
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

  const handleUpdateBalance = async (accountId: string) => {
    if (!editBalance) return;
    try {
      const res = await fetch("/api/accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          currentBalance: parseFloat(editBalance),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditingAccountId(null);
        setEditBalance("");
        onRefresh();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối");
    }
  };

  const handleDelete = async (acc: Account) => {
    const confirmed = confirm(
      `⚠️ Bạn có chắc muốn xóa tài khoản "${acc.name}" không?\n\nToàn bộ giao dịch liên quan đến tài khoản này cũng sẽ bị xóa theo.`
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
          alert(data.error || "Có lỗi xảy ra");
        }
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi xóa tài khoản");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eurVndRate: parseFloat(eurVndRate),
          warningThreshold: parseFloat(warningThreshold),
        }),
      });
      const data = await res.json();
      if (data.success) {
        alert("Đã cập nhật tỷ giá và cài đặt thành công!");
        onRefresh();
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối");
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* DANH SÁCH TÀI KHOẢN VÀ ĐỐI SOÁT */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            Tài khoản ngân hàng & Đối soát số dư
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Bạn có thể cập nhật nhanh số dư thực tế theo App ngân hàng (S-Mobiili, Holvi, ACB) bất cứ lúc nào.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => {
            const isEditing = editingAccountId === acc.id;
            return (
              <div
                key={acc.id}
                className="p-5 border border-zinc-200 dark:border-zinc-800 rounded-2xl bg-zinc-50/50 dark:bg-zinc-800/40 space-y-3 relative group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    {acc.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      Ví: {acc.owner}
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

                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={editBalance}
                      onChange={(e) => setEditBalance(e.target.value)}
                      placeholder="Số dư thực tế..."
                      className="flex-1 px-3 py-1.5 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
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
                      <div className="text-xl font-black text-zinc-900 dark:text-zinc-50">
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
      </div>

      {/* CÀI ĐẶT TỶ GIÁ VÀ HẠN MỨC CẢNH BÁO */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div>
          <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
            Cài đặt Tỷ giá EUR/VND & Hạn mức cảnh báo thắt chặt
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Tự động quy đổi tài khoản Việt Nam sang EUR và kích hoạt cảnh báo nguy cơ thiếu hụt.
          </p>
        </div>

        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
              Tỷ giá quy đổi (1 EUR = bao nhiêu VND)
            </label>
            <input
              type="number"
              required
              value={eurVndRate}
              onChange={(e) => setEurVndRate(e.target.value)}
              className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-zinc-600 dark:text-zinc-400">
              Ngưỡng cảnh báo số dư an toàn tối thiểu (€)
            </label>
            <input
              type="number"
              required
              value={warningThreshold}
              onChange={(e) => setWarningThreshold(e.target.value)}
              className="w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 transition-all"
            >
              {savingSettings ? "Đang lưu..." : "Lưu cài đặt tỷ giá & cảnh báo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
