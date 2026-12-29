"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Lock,
  PlusCircle,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import DashboardView from "@/components/DashboardViewNew";
import { TransactionsView } from "@/components/TransactionsView";
import { RecurringView } from "@/components/RecurringView";
import { AccountsView } from "@/components/AccountsView";
import { FamilySettings } from "@/components/FamilySettings";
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
import { ArchiveTransactionModal } from "@/components/ArchiveTransactionModal";
import { ReceiptModal, type ReceiptDTO } from "@/components/ReceiptModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Loader2 } from "lucide-react";

type Tab = "dashboard" | "transactions" | "recurring" | "accounts" | "settings";

const TAB_TO_PATH: Record<Tab, string> = {
  dashboard: "/",
  transactions: "/transactions",
  recurring: "/recurring",
  accounts: "/wallets",
  settings: "/settings",
};

function pathToTab(pathname: string): Tab {
  if (pathname.startsWith("/transactions")) return "transactions";
  if (pathname.startsWith("/recurring")) return "recurring";
  if (pathname.startsWith("/wallets")) return "accounts";
  if (pathname.startsWith("/settings")) return "settings";
  return "dashboard";
}

type PendingConfirm = {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  action: () => Promise<void>;
};

/** Gọi API và đọc JSON; đổi lỗi mạng/JSON thành câu tiếng Việt để hiện ngay trong hộp thoại. */
async function requestJson(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<{ success?: boolean; error?: string; data?: unknown }> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new Error("Không kết nối được máy chủ, vui lòng thử lại.");
  }
  try {
    return await res.json();
  } catch {
    throw new Error("Máy chủ trả về dữ liệu không hợp lệ, vui lòng thử lại.");
  }
}

/**
 * Đọc mã beta từ link mời tạo nhà: `?beta=...` hoặc `#beta=...`.
 * Dùng hash để mã không bị ghi vào log máy chủ; query vẫn được hỗ trợ cho tiện chia sẻ.
 */
function readBetaCodeFromLocation(): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  const queryCode = url.searchParams.get("beta") ?? url.searchParams.get("ma") ?? "";
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
  const hashCode = hashParams.get("beta") ?? hashParams.get("ma") ?? "";
  return (queryCode || hashCode).trim().toUpperCase().slice(0, 64);
}

/** Trang giới thiệu trỏ tới `/?tao-nha=1` để mở thẳng form tạo nhà. */
function shouldOpenRegisterFromLocation(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  return params.has("tao-nha") || params.has("dang-ky");
}

type DashboardProps = React.ComponentProps<typeof DashboardView>;
type TransactionsProps = React.ComponentProps<typeof TransactionsView>;
type RecurringProps = React.ComponentProps<typeof RecurringView>;
type AccountsProps = React.ComponentProps<typeof AccountsView>;

export default function HomePage() {
  const [activeTab, setActiveTabState] = useState<Tab>(() =>
    typeof window !== "undefined" ? pathToTab(window.location.pathname) : "dashboard"
  );

  const setActiveTab = useCallback((tab: Tab) => {
    setActiveTabState(tab);
    if (typeof window !== "undefined") {
      const targetPath = TAB_TO_PATH[tab];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ tab }, "", `${targetPath}${window.location.search}`);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveTabState(pathToTab(window.location.pathname));
      setSelectedOwnerState(new URLSearchParams(window.location.search).get("owner") || "ALL");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const [selectedOwner, setSelectedOwnerState] = useState<string>(() => {
    if (typeof window === "undefined") return "ALL";
    return new URLSearchParams(window.location.search).get("owner") || "ALL";
  });

  const setSelectedOwner = useCallback((action: React.SetStateAction<string>) => {
    setSelectedOwnerState((prev) => {
      const owner = typeof action === "function" ? action(prev) : action;
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (owner === "ALL") url.searchParams.delete("owner");
        else url.searchParams.set("owner", owner);
        const next = `${url.pathname}${url.search}`;
        if (next !== `${window.location.pathname}${window.location.search}`) {
          window.history.pushState({ owner }, "", next);
        }
      }
      return owner;
    });
  }, []);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [confirmingTx, setConfirmingTx] = useState<ConfirmableTransaction | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionsProps["transactions"][number] | null>(null);
  const [archivingTx, setArchivingTx] = useState<TransactionsProps["transactions"][number] | null>(null);
  const [receiptTx, setReceiptTx] = useState<TransactionsProps["transactions"][number] | null>(null);
  const [notice, setNotice] = useState("");
  const [betaFromLink, setBetaFromLink] = useState("");
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [landingNotice, setLandingNotice] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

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
        const meJson = await (await fetch("/api/auth/me", { cache: "no-store" })).json();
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
        fetch("/api/dashboard", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/transactions", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/recurring", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/accounts", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/members", { cache: "no-store" }).then((r) => r.json()),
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp dữ liệu ban đầu từ API
    loadData();
  }, [loadData]);

  // Thông báo thành công tự ẩn sau 8 giây; vẫn có nút đóng thủ công.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Đọc mã beta / cờ tạo nhà sau khi hydrate để server và client render giống nhau.
  useEffect(() => {
    const code = readBetaCodeFromLocation();
    if (code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc URL một lần sau hydrate
      setBetaFromLink(code);
      setIsRegisterModalOpen(true);
    } else if (shouldOpenRegisterFromLocation()) {
      setIsRegisterModalOpen(true);
    }
    try {
      const message = sessionStorage.getItem("thuchi_notice") ?? "";
      if (message) {
        sessionStorage.removeItem("thuchi_notice");
        setLandingNotice(message);
      }
    } catch {
      // Trình duyệt chặn sessionStorage — bỏ qua thông báo.
    }
  }, []);

  // Xoá mã beta / cờ tạo nhà khỏi thanh địa chỉ sau khi đã đọc.
  useEffect(() => {
    const url = new URL(window.location.href);
    const hadBeta = Boolean(betaFromLink);
    const hadRegister = url.searchParams.has("tao-nha") || url.searchParams.has("dang-ky");
    if (!hadBeta && !hadRegister) return;
    url.searchParams.delete("beta");
    url.searchParams.delete("ma");
    url.searchParams.delete("tao-nha");
    url.searchParams.delete("dang-ky");
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
    hashParams.delete("beta");
    hashParams.delete("ma");
    url.hash = hashParams.toString();
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [betaFromLink]);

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
    // Xoá nhà xong mới có thông báo này; hiện ngay trên trang chủ thay vì đợi tải lại.
    try {
      const message = sessionStorage.getItem("thuchi_notice") ?? "";
      if (message) {
        sessionStorage.removeItem("thuchi_notice");
        setLandingNotice(message);
      } else {
        setLandingNotice("");
      }
    } catch {
      // Trình duyệt chặn sessionStorage — bỏ qua thông báo.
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
    setPendingConfirm({
      title: `Bỏ kỳ ${d}/${m}/${y}?`,
      description: "Kỳ này sẽ không được tính vào dự báo. Các kỳ khác của khoản định kỳ vẫn giữ nguyên.",
      confirmLabel: "Bỏ kỳ này",
      tone: "danger",
      action: async () => {
        const data = await requestJson(`/api/recurring/${scheduledItemId}/skip`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ occurrenceDate }),
        });
        if (!data.success) throw new Error(data.error || "Có lỗi xảy ra");
        setNotice(`Đã bỏ kỳ ${d}/${m}/${y} khỏi dự báo.`);
        await loadData();
      },
    });
  };

  /** Xoá mềm khoản định kỳ; hộp thoại xác nhận nằm ở RecurringView. */
  const handleDeleteRecurringRule = async (id: string, title: string) => {
    const data = await requestJson(`/api/recurring/${id}`, { method: "DELETE" });
    if (!data.success) throw new Error(data.error || "Có lỗi xảy ra khi lưu trữ khoản định kỳ");
    setNotice(`Đã lưu trữ khoản định kỳ "${title}". Các kỳ đã ghi nhận vẫn được giữ nguyên.`);
    await loadData();
  };

  /** Xoá mềm ví; hộp thoại xác nhận nằm ở AccountsView. */
  const handleDeleteAccount = async (id: string, name: string) => {
    const data = await requestJson(`/api/accounts/${id}`, { method: "DELETE" });
    if (!data.success) throw new Error(data.error || "Có lỗi xảy ra khi lưu trữ ví");
    setNotice(`Đã lưu trữ ví "${name}". Lịch sử giao dịch vẫn được giữ nguyên.`);
    await loadData();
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
        const normalizedType =
          item.type === "PLANNED_EXPENSE"
            ? "EXPENSE"
            : item.type === "PLANNED_INCOME"
            ? "INCOME"
            : item.type;
        res = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: item.title,
            type: normalizedType,
            amount: payment?.amount ?? item.amount,
            currency: item.currency || "EUR",
            payer: item.payer,
            beneficiary: item.beneficiary,
            accountId: item.accountId || item.account?.id,
            toAccountId: item.toAccountId || undefined,
            toAmount:
              normalizedType === "TRANSFER" && item.toAmountMinor != null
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

      let data: { success?: boolean; error?: string };
      try {
        data = await res.json();
      } catch {
        throw new Error("Máy chủ trả về dữ liệu không hợp lệ, vui lòng thử lại.");
      }
      if (!data.success) {
        throw new Error(data.error || "Có lỗi xảy ra");
      }
      setConfirmingTx(null);
      setNotice("Đã ghi nhận giao dịch.");
      await loadData();
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error("Không kết nối được máy chủ, vui lòng thử lại.");
      }
      throw err instanceof Error ? err : new Error("Có lỗi xảy ra");
    }
  };

  /** Lưu trữ mềm: gỡ khỏi danh sách ngay, báo rõ ràng, rồi đồng bộ lại dashboard. */
  const handleArchiveTransaction = async (tx: { id: string; title: string }) => {
    const res = await fetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || "Có lỗi xảy ra khi lưu trữ giao dịch");
    }
    setTransactions((prev) => prev.filter((t) => t.id !== tx.id));
    setNotice(
      `Đã lưu trữ giao dịch "${tx.title}". Giao dịch đã được ẩn khỏi sổ nhưng vẫn giữ lịch sử.`
    );
    await loadData();
  };

  /** Cập nhật ngay số món/tổng bill trên dòng giao dịch sau khi lưu hoặc xóa chi tiết bill. */
  const handleReceiptSaved = (transactionId: string, receipt: ReceiptDTO | null) => {
    setTransactions((prev) =>
      prev.map((t) =>
        t.id === transactionId
          ? {
              ...t,
              receipt: receipt
                ? {
                    id: receipt.id,
                    itemCount: receipt.items.length,
                    totalMinor: receipt.totalMinor,
                    total: receipt.total,
                    currency: receipt.currency,
                  }
                : null,
            }
          : t
      )
    );
    if (receipt) {
      setNotice(
        `Đã lưu chi tiết bill (${receipt.items.length} món) cho giao dịch. Số tiền giao dịch không thay đổi.`
      );
    } else {
      setNotice("Đã xóa chi tiết bill. Giao dịch vẫn được giữ nguyên.");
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

  // Chưa đăng nhập: trang giới thiệu công khai + nút mở đăng nhập / tạo nhà mới
  if (!currentUser) {
    return (
      <div className="flex min-h-screen flex-col bg-gradient-to-b from-zinc-50 via-white to-blue-50 dark:from-zinc-950 dark:via-zinc-950 dark:to-indigo-950">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-xl text-white shadow-md shadow-blue-500/20">
              💶
            </div>
            <div>
              <p className="text-base font-bold leading-tight text-zinc-900 dark:text-zinc-50">THU CHI</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Sổ thu chi gia đình</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsLoginModalOpen(true)}
            className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-zinc-700 transition-colors hover:bg-white hover:text-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            Đăng nhập
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-10 pt-6 sm:px-6 sm:pt-12">
          {landingNotice && (
            <p className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {landingNotice}
            </p>
          )}
          <section className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr]">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/70 px-3 py-1.5 text-xs font-bold text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300">
                <Users className="h-3.5 w-3.5" />
                Miễn phí trong giai đoạn beta 20–50 gia đình
              </span>
              <h1 className="mt-4 text-3xl font-black leading-tight tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-5xl">
                Biết trước tiền sẽ về đâu,
                <span className="block text-blue-600 dark:text-blue-400">trước khi nó rời ví.</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-base">
                THU CHI là sổ chung của cả nhà: ghi khoản thu chi, nhớ các hoá đơn định kỳ và dự báo
                dòng tiền 30–90 ngày theo từng ví. Không cần bảng tính, không cần nhớ ngày.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(true)}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-500/25 transition-colors hover:bg-blue-700"
                >
                  <PlusCircle className="h-4 w-4" />
                  Tạo nhà miễn phí
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-5 py-3 text-sm font-bold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Lock className="h-4 w-4" />
                  Đăng nhập
                </button>
              </div>
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
                Đã có link mời? Mở link đó trên điện thoại để vào nhà — không cần nhớ mã nhà.
              </p>
            </div>

            {/* Xem trước giao diện: thẻ "an toàn để chi" thu nhỏ */}
            <div className="mx-auto w-full max-w-sm rounded-[2rem] border border-zinc-200 bg-white p-3 shadow-xl shadow-blue-900/10 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="rounded-[1.5rem] bg-gradient-to-b from-blue-600 to-indigo-700 p-4 text-white">
                <div className="flex items-center justify-between text-xs font-semibold text-blue-100">
                  <span>Nhà Uy · hôm nay</span>
                  <span>30 ngày tới</span>
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-blue-100">
                  An toàn để chi
                </p>
                <p className="text-4xl font-black tracking-tight">412 €</p>
                <p className="mt-1 text-xs leading-relaxed text-blue-100">
                  Sau khi trừ tiền nhà, điện và chi tiêu thường ngày.
                </p>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">Tiền nhà</span>
                  <span className="font-bold text-red-600 dark:text-red-400">−820 €</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">Lương kỳ 1</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">+1.900 €</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <span className="h-full w-[62%] bg-blue-500" />
                  <span className="h-full w-[16%] bg-amber-400" />
                  <span className="h-full w-[22%] bg-emerald-500" />
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Số dư cuối tháng dự kiến: <strong className="text-zinc-800 dark:text-zinc-100">1.742 €</strong>
                </p>
              </div>
            </div>
          </section>

          <section className="mt-10 grid gap-3 sm:grid-cols-3">
            {[
              {
                icon: TrendingUp,
                title: "Dự báo 30 & 90 ngày",
                body: "Tính cả lương, hoá đơn và chi tiêu thường ngày. Thấy ngày ví có thể âm trước khi tới.",
              },
              {
                icon: Wallet,
                title: "Số dư suy ra từ giao dịch",
                body: "Không ghi tay số dư. Đối soát với app ngân hàng bất cứ lúc nào, mọi thay đổi đều có nhật ký.",
              },
              {
                icon: Users,
                title: "Cả nhà dùng chung",
                body: "Mời người thân bằng link một lần. Phân quyền rõ ràng, thu hồi thiết bị khi cần.",
              },
            ].map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-zinc-200 bg-white/80 p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                    <Icon className="h-5 w-5" />
                  </span>
                  <p className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">{feature.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {feature.body}
                  </p>
                </div>
              );
            })}
          </section>

          <section className="mt-8 rounded-3xl border border-zinc-200 bg-white/80 p-5 dark:border-zinc-800 dark:bg-zinc-900/60 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-50">
                  <CalendarClock className="h-4 w-4 text-blue-600" />
                  Bắt đầu trong 2 phút
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Tạo nhà, thêm ví, rồi mời người thân bằng link dùng một lần.
                </p>
              </div>
              <Link
                href="/gioi-thieu"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-blue-600 hover:underline dark:text-blue-400"
              >
                Xem cách hoạt động
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
      </main>

        <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-4 py-5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 sm:px-6">
          <p>© {new Date().getFullYear()} THU CHI · Ứng dụng thu chi gia đình</p>
          <nav className="flex flex-wrap gap-x-4 gap-y-0">
            <Link
              href="/gioi-thieu"
              className="inline-flex min-h-11 items-center font-semibold hover:text-blue-600 dark:hover:text-blue-400"
            >
              Giới thiệu
            </Link>
            <Link
              href="/dieu-khoan"
              className="inline-flex min-h-11 items-center font-semibold hover:text-blue-600 dark:hover:text-blue-400"
            >
              Điều khoản
            </Link>
            <Link
              href="/bao-mat"
              className="inline-flex min-h-11 items-center font-semibold hover:text-blue-600 dark:hover:text-blue-400"
            >
              Bảo mật
            </Link>
          </nav>
        </footer>

        <LoginModal
          isOpen={isLoginModalOpen}
          onClose={() => setIsLoginModalOpen(false)}
          onLoginSuccess={async (user) => {
            setIsLoginModalOpen(false);
            await handleLoginSuccess(user);
          }}
          onCreateFamily={() => {
            setIsLoginModalOpen(false);
            setIsRegisterModalOpen(true);
          }}
        />
        <RegisterModal
          key={`register-${betaFromLink}`}
          isOpen={isRegisterModalOpen}
          initialBetaCode={betaFromLink}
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

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 pb-24 sm:p-6 sm:pb-8 lg:p-8">
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <p>{notice}</p>
            <button
              type="button"
              onClick={() => setNotice("")}
              aria-label="Đóng thông báo"
              className="-my-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {activeTab === "dashboard" && dashboardData && (
          <DashboardView
            data={dashboardData}
            selectedOwner={selectedOwner}
            onRefresh={() => loadData()}
            onMarkComplete={handleMarkComplete}
            onSkipOccurrence={handleSkipOccurrence}
            onAddTransaction={() => setIsAddModalOpen(true)}
          />
        )}

        {activeTab === "transactions" && (
          <TransactionsView
            transactions={transactions}
            selectedOwner={selectedOwner}
            onMarkComplete={handleMarkComplete}
            onArchiveTransaction={(tx) => setArchivingTx(tx)}
            onEditTransaction={(tx) => setEditingTx(tx)}
            onOpenReceipt={(tx) => setReceiptTx(tx)}
            onOpenImport={() => setIsImportModalOpen(true)}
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
            currentMemberId={currentUser.id}
            onFamilyDeleted={handleLogout}
            onOpenAddMember={() => setIsAddMemberModalOpen(true)}
          />
        )}
        {activeTab === "settings" && currentUser.family && (
          <FamilySettings
            family={currentUser.family}
            members={members}
            isOwner={currentUser.role === "OWNER"}
            currentUsername={currentUser.username}
            currentMemberId={currentUser.id}
            onFamilyNameSaved={() => loadData()}
            onMembersChanged={() => loadData()}
            onFamilyDeleted={handleLogout}
            onOpenAddMember={() => setIsAddMemberModalOpen(true)}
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

      <ArchiveTransactionModal
        transaction={archivingTx}
        onClose={() => setArchivingTx(null)}
        onConfirm={handleArchiveTransaction}
      />

      {receiptTx && (
        <ReceiptModal
          transaction={receiptTx}
          onClose={() => setReceiptTx(null)}
          onSaved={handleReceiptSaved}
        />
      )}

      <MemberManagementModal
        isOpen={isAddMemberModalOpen}
        onClose={() => setIsAddMemberModalOpen(false)}
        onSuccess={() => loadData()}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ""}
        description={pendingConfirm?.description}
        confirmLabel={pendingConfirm?.confirmLabel}
        tone={pendingConfirm?.tone}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (pendingConfirm) await pendingConfirm.action();
        }}
      />
    </div>
  );
}
