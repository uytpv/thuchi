"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { DashboardView } from "@/components/DashboardView";
import { TransactionsView } from "@/components/TransactionsView";
import { RecurringView } from "@/components/RecurringView";
import { AccountsView } from "@/components/AccountsView";
import { TransactionModal } from "@/components/TransactionModal";
import {
  CompleteConfirmModal,
  ConfirmableTransaction,
} from "@/components/CompleteConfirmModal";
import { LoginModal, FamilyMember } from "@/components/LoginModal";
import { MemberManagementModal } from "@/components/MemberManagementModal";
import { Loader2 } from "lucide-react";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "transactions" | "recurring" | "accounts">("dashboard");
  const [selectedOwner, setSelectedOwner] = useState<string>("ALL");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [confirmingTx, setConfirmingTx] = useState<ConfirmableTransaction | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);

  // Người dùng hiện tại
  const [currentUser, setCurrentUser] = useState<FamilyMember | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);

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
      const [dashRes, txRes, recRes, accRes, memberRes, meRes] = await Promise.all([
        fetch("/api/dashboard"),
        fetch("/api/transactions"),
        fetch("/api/recurring"),
        fetch("/api/accounts"),
        fetch("/api/members"),
        fetch("/api/auth/me"),
      ]);

      const [dashJson, txJson, recJson, accJson, memberJson, meJson] = await Promise.all([
        dashRes.json(),
        txRes.json(),
        recRes.json(),
        accRes.json(),
        memberRes.json(),
        meRes.json(),
      ]);

      if (dashJson.success) setDashboardData(dashJson.data);
      if (txJson.success) setTransactions(txJson.data);
      if (recJson.success) setRecurringRules(recJson.data);
      if (memberJson.success) setMembers(memberJson.data);
      if (accJson.success) {
        setAccounts(accJson.data.accounts || []);
        setCategories(accJson.data.categories || []);
        if (accJson.data.setting) setSetting(accJson.data.setting);
      }

      // Xử lý thông tin đăng nhập
      if (meJson.success && meJson.data) {
        setCurrentUser(meJson.data);
      } else {
        // Chưa đăng nhập -> Mở modal chọn người
        setIsLoginModalOpen(true);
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

  // Đăng nhập thành công
  const handleLoginSuccess = (user: FamilyMember) => {
    setCurrentUser(user);
    setIsLoginModalOpen(false);
    // Tự động chuyển bộ lọc theo tài khoản vừa đăng nhập
    setSelectedOwner(user.username);
  };

  // Xóa thành viên gia đình (Ảnh hưởng toàn bộ dữ liệu liên quan)
  const handleDeleteMember = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/members?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        if (currentUser?.id === id) {
          setCurrentUser(null);
          setIsLoginModalOpen(true);
        }
        await loadData();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối");
    }
  };

  // Xóa khoản định kỳ (Ảnh hưởng các lịch dự kiến tương lai)
  const handleDeleteRecurringRule = async (id: string, title: string) => {
    try {
      const res = await fetch(`/api/recurring/${id}`, {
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

  // Xóa tài khoản ngân hàng (Ảnh hưởng các giao dịch liên quan)
  const handleDeleteAccount = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/accounts/${id}`, {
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

  // Mở hộp thoại xác nhận đã thu/chi kèm ngày thực hiện thực tế
  const handleMarkComplete = async (_id: string, item?: any) => {
    if (item) {
      setConfirmingTx(item as ConfirmableTransaction);
    }
  };

  // Thực thi xác nhận đã thu/chi sau khi người dùng nhập ngày thực tế
  const executeMarkComplete = async (
    item: ConfirmableTransaction,
    actualDateIso: string
  ) => {
    try {
      let res: Response;
      if (item.id.startsWith("rec_")) {
        res = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: item.title,
            type: item.type,
            amount: item.amount,
            currency: item.currency || "EUR",
            payer: item.payer,
            beneficiary: item.beneficiary,
            accountId: item.accountId || item.account?.id,
            categoryId: item.categoryId || undefined,
            recurringRuleId: item.recurringRuleId,
            status: "COMPLETED",
            expectedDate: item.expectedDate,
            actualDate: actualDateIso,
            notes: item.notes,
          }),
        });
      } else {
        res = await fetch(`/api/transactions/${item.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "COMPLETED",
            actualDate: actualDateIso,
          }),
        });
      }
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
        currentUser={currentUser}
        members={members}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onSwitchUser={() => setIsLoginModalOpen(true)}
        onOpenAddMember={() => setIsAddMemberModalOpen(true)}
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
            members={members}
            selectedOwner={selectedOwner}
            onRefresh={loadData}
            onDeleteRule={handleDeleteRecurringRule}
          />
        )}

        {activeTab === "accounts" && (
          <AccountsView
            accounts={accounts}
            members={members}
            selectedOwner={selectedOwner}
            setting={setting}
            onRefresh={loadData}
            onDeleteAccount={handleDeleteAccount}
          />
        )}
      </main>

      {/* Modal Nhập Thu Chi Nhanh */}
      <TransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        accounts={accounts}
        categories={categories}
        members={members}
        currentUser={currentUser}
        onSuccess={loadData}
      />

      {/* Modal xác nhận đã thu / đã chi kèm ngày thực tế */}
      <CompleteConfirmModal
        item={confirmingTx}
        onClose={() => setConfirmingTx(null)}
        onConfirm={executeMarkComplete}
      />

      {/* Modal Đăng nhập / Chọn người dùng */}
      <LoginModal
        isOpen={isLoginModalOpen}
        members={members}
        onLoginSuccess={handleLoginSuccess}
        onOpenAddMember={() => {
          setIsLoginModalOpen(false);
          setIsAddMemberModalOpen(true);
        }}
        onDeleteMember={handleDeleteMember}
      />

      {/* Modal Thêm Thành Viên / Con cái */}
      <MemberManagementModal
        isOpen={isAddMemberModalOpen}
        onClose={() => setIsAddMemberModalOpen(false)}
        onSuccess={loadData}
      />
    </div>
  );
}
