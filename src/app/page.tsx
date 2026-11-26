"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { DashboardView } from "@/components/DashboardView";
import { TransactionsView } from "@/components/TransactionsView";
import { RecurringView } from "@/components/RecurringView";
import { AccountsView } from "@/components/AccountsView";
import { TransactionModal } from "@/components/TransactionModal";
import { Loader2 } from "lucide-react";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "transactions" | "recurring" | "accounts">("dashboard");
  const [selectedOwner, setSelectedOwner] = useState<string>("ALL");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [recurringRules, setRecurringRules] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [setting, setSetting] = useState<any>({ eurVndRate: 27000, warningThreshold: 200 });
  const [loading, setLoading] = useState(true);

  // Tải dữ liệu toàn bộ hệ thống
  const loadData = useCallback(async () => {
    try {
      const [dashRes, txRes, recRes, accRes] = await Promise.all([
        fetch("/api/dashboard"),
        fetch("/api/transactions"),
        fetch("/api/recurring"),
        fetch("/api/accounts"),
      ]);

      const [dashJson, txJson, recJson, accJson] = await Promise.all([
        dashRes.json(),
        txRes.json(),
        recRes.json(),
        accRes.json(),
      ]);

      if (dashJson.success) setDashboardData(dashJson.data);
      if (txJson.success) setTransactions(txJson.data);
      if (recJson.success) setRecurringRules(recJson.data);
      if (accJson.success) {
        setAccounts(accJson.data.accounts || []);
        setCategories(accJson.data.categories || []);
        if (accJson.data.setting) setSetting(accJson.data.setting);
      }
    } catch (err) {
      console.error("Lỗi nạp dữ liệu:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Đánh dấu giao dịch hoàn thành (1 chạm)
  const handleMarkComplete = async (id: string) => {
    try {
      const res = await fetch(`/api/transactions/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "COMPLETED" }),
      });
      const data = await res.json();
      if (data.success) {
        await loadData();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối");
    }
  };

  // Xóa giao dịch
  const handleDeleteTransaction = async (id: string) => {
    try {
      const res = await fetch(`/api/transactions/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        await loadData();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin mb-3" />
        <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
          Đang nạp sổ thu chi gia đình & quán...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100/60 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 flex flex-col selection:bg-blue-500 selection:text-white">
      {/* Thanh điều hướng chính */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedOwner={selectedOwner}
        setSelectedOwner={setSelectedOwner}
        onOpenAddModal={() => setIsAddModalOpen(true)}
      />

      {/* Nội dung chính theo Tab */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === "dashboard" && dashboardData && (
          <DashboardView
            data={dashboardData}
            selectedOwner={selectedOwner}
            onRefresh={loadData}
            onMarkComplete={handleMarkComplete}
          />
        )}

        {activeTab === "transactions" && (
          <TransactionsView
            transactions={transactions}
            selectedOwner={selectedOwner}
            onRefresh={loadData}
            onMarkComplete={handleMarkComplete}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeTab === "recurring" && (
          <RecurringView
            rules={recurringRules}
            accounts={accounts}
            categories={categories}
            selectedOwner={selectedOwner}
            onRefresh={loadData}
          />
        )}

        {activeTab === "accounts" && (
          <AccountsView
            accounts={accounts}
            setting={setting}
            onRefresh={loadData}
          />
        )}
      </main>

      {/* Modal Nhập Thu Chi Nhanh */}
      <TransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        accounts={accounts}
        categories={categories}
        onSuccess={loadData}
      />
    </div>
  );
}
