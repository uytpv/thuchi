"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import DashboardView from "@/components/DashboardViewNew";
import { TransactionsView } from "@/components/TransactionsView";
import { RecurringView } from "@/components/RecurringView";
import { AccountsView } from "@/components/AccountsView";
import { TransactionModal } from "@/components/TransactionModal";
import { EditTransactionModal } from "@/components/EditTransactionModal";
import { ImportCsvModal } from "@/components/ImportCsvModal";
import {
  CompleteConfirmModal,
  ConfirmableTransaction,
} from "@/components/CompleteConfirmModal";
import { LoginModal, FamilyMember } from "@/components/LoginModal";
import { RegisterModal } from "@/components/RegisterModal";
import { MemberManagementModal } from "@/components/MemberManagementModal";
import { Loader2 } from "lucide-react";

type Tab = "dashboard" | "transactions" | "recurring" | "accounts";

type DashboardProps = React.ComponentProps<typeof DashboardView>;
type TransactionsProps = React.ComponentProps<typeof TransactionsView>;
type RecurringProps = React.ComponentProps<typeof RecurringView>;
type AccountsProps = React.ComponentProps<typeof AccountsView>;

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [selectedOwner, setSelectedOwner] = useState<string>("ALL");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [confirmingTx, setConfirmingTx] = useState<ConfirmableTransaction | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionsProps["transactions"][number] | null>(null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<FamilyMember | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);

  const [dashboardData, setDashboardData] = useState<DashboardProps["data"] | null>(null);
  const [transactions, setTransactions] = useState<TransactionsProps["transactions"]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringProps["rules"]>([]);
  const [accounts, setAccounts] = useState<AccountsProps["accounts"]>([]);
  const [categories, setCategories] = useState<RecurringProps["categories"]>([]);
  const [setting, setSetting] = useState<AccountsProps["setting"]>({ eurVndRate: 27000, warningThreshold: 200 });
  const [loading, setLoading] = useState(true);

  /**
   * Tải toàn bộ dữ liệu. Nếu chưa đăng nhập thì dừng và hiện màn hình đăng nhập.
   * Tham số `knownUser` cho phép tải ngay sau khi đăng nhập (state chưa kịp cập nhật).
   */
  const loadData = useCallback(async (knownUser?: FamilyMember | null) => {
    try {
      let user: FamilyMember | null = null;
      if (knownUser !== undefined) {
        user = knownUser;
      } else {
        const meJson = await (await fetch("/api/auth/me")).json();
        user = meJson.success ? meJson.data : null;
      }

      if (!user) {
        setCurrentUser(null);
        setDashboardData(null);
        setLoading(false);
        return;
      }
      setCurrentUser(user);

      const [dashJson, txJson, recJson, accJson, memberJson] = await Promise.all([
        fetch("/api/dashboard").then((r) => r.json()),
        fetch("/api/transactions").then((r) => r.json()),
        fetch("/api/recurring").then((r) => r.json()),
        fetch("/api/accounts").then((r) => r.json()),
        fetch("/api/members").then((r) => r.json()),
      ]);

      if (dashJson.success) setDashboardData(dashJson.data);
      if (txJson.success) setTransactions(txJson.data);
      if (recJson.success) setRecurringRules(recJson.data);
      if (memberJson.success) {
        const activeMembers: FamilyMember[] = memberJson.data;
        setMembers(activeMembers);
        // Nếu người đang lọc vừa bị lưu trữ, quay về xem cả nhà.
        setSelectedOwner((prev) =>
          prev === "ALL" ||
          activeMembers.some((m) => m.username.toLowerCase() === prev.toLowerCase())
            ? prev
            : "ALL"
        );
      }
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu ban đầu từ API
    loadData();
  }, [loadData]);

  const handleLoginSuccess = async (user: FamilyMember) => {
    setCurrentUser(user);
    setLoading(true);
    await loadData(user);
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // bỏ qua
    }
    setCurrentUser(null);
    setDashboardData(null);
    setTransactions([]);
    setRecurringRules([]);
    setAccounts([]);
    setMembers([]);
    setActiveTab("dashboard");
  };

  const handleSkipOccurrence = async (scheduledItemId: string, occurrenceDate: string) => {
    const [y, m, d] = occurrenceDate.split("-");
    if (!window.confirm(`Bỏ kỳ ${d}/${m}/${y}? Kỳ này sẽ không được tính vào dự báo.`)) return;
    try {
      const res = await fetch(`/api/recurring/${scheduledItemId}/skip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occurrenceDate }),
      });
      const data = await res.json();
      if (data.success) await loadData();
      else alert(data.error || "Có lỗi xảy ra");
    } catch {
      alert("Lỗi kết nối");
    }
  };

  const handleDeleteRecurringRule = async (id: string, title: string) => {
    if (!window.confirm(`Lưu trữ khoản định kỳ "${title}"?`)) return;
    try {
      const res = await fetch(`/api/recurring/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) await loadData();
      else alert(data.error || "Có lỗi xảy ra");
    } catch {
      alert("Lỗi kết nối");
    }
  };

  const handleDeleteAccount = async (id: string, name: string) => {
    if (!window.confirm(`Lưu trữ ví "${name}"?`)) return;
    try {
      const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) await loadData();
      else alert(data.error || "Có lỗi xảy ra");
    } catch {
      alert("Lỗi kết nối");
    }
  };

  /** Mở hộp thoại xác nhận ngày thực tế trước khi ghi nhận. */
  const handleMarkComplete = async (id: string, item?: unknown) => {
    if (item && typeof item === "object") {
      const raw = item as ConfirmableTransaction;
      const account = raw.accountId ? accounts.find((a) => a.id === raw.accountId) : undefined;
      setConfirmingTx(
        account
          ? { ...raw, account: { id: account.id, name: account.name, currency: account.currency } }
          : raw
      );
      return;
    }
    const tx = transactions.find((t) => t.id === id);
    if (tx) setConfirmingTx(tx as ConfirmableTransaction);
  };

  const executeMarkComplete = async (
    item: ConfirmableTransaction,
    actualDateIso: string,
    payment?: { amount: number; deferredDate?: string }
  ) => {
    try {
      let res: Response;

      if (item.scheduledItemId) {
        // Ghi nhận một kỳ của khoản định kỳ (có thể trả một phần)
        res = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: item.title,
            type: item.type,
            amount: payment?.amount ?? item.amount,
            currency: item.currency || "EUR",
            payer: item.payer,
            beneficiary: item.beneficiary,
            accountId: item.accountId || item.account?.id,
            toAccountId: item.toAccountId || undefined,
            toAmount:
              item.type === "TRANSFER" && item.toAmountMinor != null
                ? item.toAmountMinor / 10 ** ((item.toCurrency ?? "EUR") === "VND" ? 0 : 2)
                : undefined,
            categoryId: item.categoryId || undefined,
            recurringRuleId: item.scheduledItemId,
            occurrenceDate: item.occurrenceDate || item.expectedDate,
            status: "COMPLETED",
            expectedDate: item.occurrenceDate || item.expectedDate,
            actualDate: actualDateIso,
            deferredDate: payment?.deferredDate,
            notes: item.notes,
          }),
        });
      } else {
        const realId = item.id.replace(/^tx_/, "");
        const paidAmount = payment?.amount;
        const isPartial =
          paidAmount !== undefined && paidAmount > 0 && paidAmount < item.amount - 0.005;
        res = await fetch(`/api/transactions/${realId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "COMPLETED",
            actualDate: actualDateIso,
            ...(isPartial
              ? {
                  paidAmount,
                  remainingExpectedDate: payment?.deferredDate,
                }
              : {}),
          }),
        });
      }

      const data = await res.json();
      if (data.success) {
        setConfirmingTx(null);
        await loadData();
      } else {
        alert(data.error || "Có lỗi xảy ra");
      }
    } catch {
      alert("Lỗi kết nối");
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!window.confirm("Xóa giao dịch này?")) return;
    try {
      const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) await loadData();
      else alert(data.error || "Có lỗi xảy ra");
    } catch {
      alert("Lỗi kết nối");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin mb-3" />
        <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
          Đang nạp sổ thu chi gia đình…
        </p>
      </div>
    );
  }

  // Chưa đăng nhập: chỉ hiện màn hình đăng nhập / tạo nhà mới
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-zinc-100 to-blue-50 dark:from-zinc-950 dark:to-indigo-950">
        <LoginModal
          isOpen={!isRegisterModalOpen}
          onLoginSuccess={handleLoginSuccess}
          onCreateFamily={() => setIsRegisterModalOpen(true)}
        />
        <RegisterModal
          isOpen={isRegisterModalOpen}
          onClose={() => setIsRegisterModalOpen(false)}
          onSuccess={async (user) => {
            setIsRegisterModalOpen(false);
            await handleLoginSuccess(user);
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100/60 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 flex flex-col selection:bg-blue-500 selection:text-white">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedOwner={selectedOwner}
        setSelectedOwner={setSelectedOwner}
        currentUser={currentUser}
        members={members}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onSwitchUser={handleLogout}
        onOpenAddMember={() => setIsAddMemberModalOpen(true)}
        onOpenImport={() => setIsImportModalOpen(true)}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {activeTab === "dashboard" && dashboardData && (
          <DashboardView
            data={dashboardData}
            selectedOwner={selectedOwner}
            onRefresh={() => loadData()}
            onMarkComplete={handleMarkComplete}
            onSkipOccurrence={handleSkipOccurrence}
          />
        )}

        {activeTab === "transactions" && (
          <TransactionsView
            transactions={transactions}
            selectedOwner={selectedOwner}
            onRefresh={() => loadData()}
            onMarkComplete={handleMarkComplete}
            onDeleteTransaction={handleDeleteTransaction}
            onEditTransaction={(tx) => setEditingTx(tx)}
          />
        )}

        {activeTab === "recurring" && (
          <RecurringView
            rules={recurringRules}
            accounts={accounts}
            categories={categories}
            members={members}
            selectedOwner={selectedOwner}
            onRefresh={() => loadData()}
            onDeleteRule={handleDeleteRecurringRule}
          />
        )}

        {activeTab === "accounts" && (
          <AccountsView
            accounts={accounts}
            members={members}
            selectedOwner={selectedOwner}
            setting={setting}
            onRefresh={() => loadData()}
            onDeleteAccount={handleDeleteAccount}
            family={currentUser.family}
            currentUserRole={currentUser.role}
            currentUsername={currentUser.username}
            onFamilyDeleted={handleLogout}
          />
        )}
      </main>

      <TransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        accounts={accounts}
        categories={categories}
        members={members}
        currentUser={currentUser}
        onSuccess={() => loadData()}
      />

      <ImportCsvModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        accounts={accounts}
        onSuccess={() => loadData()}
      />

      <CompleteConfirmModal
        item={confirmingTx}
        onClose={() => setConfirmingTx(null)}
        onConfirm={executeMarkComplete}
      />

      <EditTransactionModal
        transaction={editingTx}
        accounts={accounts}
        categories={categories}
        members={members}
        onClose={() => setEditingTx(null)}
        onSuccess={() => loadData()}
      />

      <MemberManagementModal
        isOpen={isAddMemberModalOpen}
        onClose={() => setIsAddMemberModalOpen(false)}
        onSuccess={() => loadData()}
      />
    </div>
  );
}
