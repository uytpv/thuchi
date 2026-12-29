"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Check,
  Copy,
  Download,
  Home as HomeIcon,
  KeyRound,
  Link2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { FamilyMember } from "./LoginModal";
import { InviteLinkPanel } from "./InviteLinkPanel";
import { DeviceManager } from "./DeviceManager";
import { ArchiveMemberModal } from "./ArchiveMemberModal";
import { PinPromptModal, type PinPromptResult } from "./PinPromptModal";
import { useEscapeClose } from "@/lib/use-escape-close";

type ArchivedMember = FamilyMember & { archivedAt?: string | null };

interface FamilySettingsProps {
  family: {
    id: string;
    name: string;
    inviteCode: string;
    currency: string;
    eurVndRate: number;
  };
  members: FamilyMember[];
  isOwner: boolean;
  currentUsername?: string;
  currentMemberId?: string;
  onFamilyNameSaved: () => void;
  onMembersChanged?: () => void;
  onFamilyDeleted: () => void;
  /** Mở hộp thoại thêm thành viên (chủ nhà). */
  onOpenAddMember?: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Chủ nhà",
  ADULT: "Người lớn",
  PARENT: "Bố / Mẹ",
  CHILD: "Con cái",
  BUSINESS: "Quán",
  OTHER: "Khác",
};

type PinDialog =
  | { kind: "export" }
  | { kind: "delete" }
  | { kind: "restore"; member: ArchivedMember }
  | { kind: "reset"; member: FamilyMember };

type ResetLinkData = {
  url: string;
  expiresAt: string;
  days: number;
  member: { name: string; username: string };
};

export const FamilySettings: React.FC<FamilySettingsProps> = ({
  family,
  members,
  isOwner,
  currentUsername,
  currentMemberId,
  onFamilyNameSaved,
  onMembersChanged,
  onFamilyDeleted,
  onOpenAddMember,
}) => {
  const [name, setName] = useState(family.name);
  const [savingName, setSavingName] = useState(false);
  const [primaryCurrency, setPrimaryCurrency] = useState("EUR");
  const [rates, setRates] = useState<{ VND: string; USD: string; CAD: string }>({
    VND: "27000",
    USD: "1.08",
    CAD: "1.50",
  });
  const [savingRates, setSavingRates] = useState(false);
  const [rateMessage, setRateMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteMember, setInviteMember] = useState<FamilyMember | null>(null);
  const [archiveMember, setArchiveMember] = useState<FamilyMember | null>(null);
  const [archivedMembers, setArchivedMembers] = useState<ArchivedMember[]>([]);
  const [memberError, setMemberError] = useState("");
  const [pinDialog, setPinDialog] = useState<PinDialog | null>(null);
  const [resetResult, setResetResult] = useState<ResetLinkData | null>(null);
  const [resetCopied, setResetCopied] = useState(false);

  // Đóng các hộp thoại phụ bằng Esc (bấm ra ngoài đã có ở lớp phủ).
  useEscapeClose(Boolean(inviteMember), () => setInviteMember(null));
  useEscapeClose(Boolean(resetResult), () => setResetResult(null));

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinSaving, setPinSaving] = useState(false);
  const [pinError, setPinError] = useState("");
  const [pinMessage, setPinMessage] = useState("");

  const loadArchived = useCallback(async () => {
    try {
      const res = await fetch("/api/members");
      const data = await res.json();
      if (data.success) setArchivedMembers(data.archived ?? []);
    } catch {
      // Không chặn phần còn lại của cài đặt nếu tải danh sách lưu trữ lỗi.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải danh sách thành viên đã lưu trữ từ API
    loadArchived();
    fetch("/api/family")
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.data) {
          if (data.data.currency) setPrimaryCurrency(data.data.currency);
          if (data.data.exchangeRates) {
            setRates({
              VND: String(data.data.exchangeRates.VND ?? data.data.eurVndRate ?? 27000),
              USD: String(data.data.exchangeRates.USD ?? 1.08),
              CAD: String(data.data.exchangeRates.CAD ?? 1.5),
            });
          }
        }
      })
      .catch(() => {});
  }, [loadArchived]);

  const handleSaveCurrencySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSavingRates(true);
    setRateMessage("");
    setError("");
    try {
      const res = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency: primaryCurrency,
          exchangeRates: {
            VND: Number(rates.VND),
            USD: Number(rates.USD),
            CAD: Number(rates.CAD),
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setRateMessage("Đã lưu cài đặt tiền tệ & tỷ giá");
        await onFamilyNameSaved();
      } else {
        setError(data.error || "Không lưu được cài đặt tiền tệ");
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setSavingRates(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(family.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // trình duyệt chặn clipboard — người dùng có thể tự chọn mã
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed === family.name) return;
    setSavingName(true);
    setError("");
    try {
      const res = await fetch("/api/family", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (data.success) {
        onFamilyNameSaved();
      } else {
        setError(data.error || "Không lưu được tên nhà");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setSavingName(false);
    }
  };

  /** Tải JSON — máy chủ yêu cầu PIN hiện tại và ghi nhật ký. */
  const handleExport = async (pin: string): Promise<PinPromptResult> => {
    try {
      const res = await fetch("/api/family/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        return { ok: false, error: data?.error || "Không xuất được dữ liệu" };
      }
      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "thuchi-du-lieu.json";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNotice("Đã tải bản sao lưu JSON. Hãy cất file ở nơi an toàn.");
      return { ok: true };
    } catch {
      return { ok: false, error: "Lỗi kết nối máy chủ" };
    }
  };

  const handleRestore = async (member: ArchivedMember, pin: string): Promise<PinPromptResult> => {
    try {
      const res = await fetch("/api/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, restore: true, pin }),
      });
      const data = await res.json();
      if (!data.success) return { ok: false, error: data.error || "Không khôi phục được thành viên" };
      await loadArchived();
      onMembersChanged?.();
      return { ok: true };
    } catch {
      return { ok: false, error: "Lỗi kết nối" };
    }
  };

  const handleResetPin = async (member: FamilyMember, pin: string): Promise<PinPromptResult> => {
    try {
      const res = await fetch("/api/members/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, pin }),
      });
      const data = await res.json();
      if (!data.success) return { ok: false, error: data.error || "Không tạo được link đặt lại PIN" };
      setResetResult(data.data);
      setResetCopied(false);
      return { ok: true };
    } catch {
      return { ok: false, error: "Lỗi kết nối" };
    }
  };

  const handleDeleteFamily = async (pin: string): Promise<PinPromptResult> => {
    try {
      const res = await fetch("/api/family", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmName: confirmName.trim(), pin }),
      });
      const data = await res.json();
      if (!data.success) return { ok: false, error: data.error || "Không xoá được dữ liệu" };
      try {
        sessionStorage.setItem(
          "thuchi_notice",
          "Đã xoá nhà và toàn bộ dữ liệu trên máy chủ. Cảm ơn bạn đã dùng thử THU CHI."
        );
      } catch {
        // Trình duyệt chặn sessionStorage — vẫn tiếp tục xoá.
      }
      onFamilyDeleted();
      return { ok: true };
    } catch {
      return { ok: false, error: "Lỗi kết nối" };
    }
  };

  const handleChangeOwnPin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pinSaving || !currentMemberId) return;
    setPinError("");
    setPinMessage("");
    if (!/^\d{4,12}$/.test(currentPin)) {
      setPinError("Nhập PIN hiện tại của bạn");
      return;
    }
    if (!/^\d{6,12}$/.test(newPin)) {
      setPinError("PIN mới phải là 6–12 chữ số");
      return;
    }
    if (newPin !== confirmPin) {
      setPinError("Hai lần nhập PIN mới chưa giống nhau");
      return;
    }
    if (newPin === currentPin) {
      setPinError("PIN mới phải khác PIN hiện tại");
      return;
    }
    setPinSaving(true);
    try {
      const res = await fetch("/api/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: currentMemberId, pin: newPin, currentPin }),
      });
      const data = await res.json();
      if (data.success) {
        setCurrentPin("");
        setNewPin("");
        setConfirmPin("");
        setPinMessage("Đã đổi PIN. Lần đăng nhập sau hãy dùng PIN mới.");
      } else {
        setPinError(data.error || "Không đổi được PIN");
      }
    } catch {
      setPinError("Lỗi kết nối");
    } finally {
      setPinSaving(false);
    }
  };

  const copyResetLink = async () => {
    if (!resetResult) return;
    try {
      await navigator.clipboard.writeText(resetResult.url);
      setResetCopied(true);
      setTimeout(() => setResetCopied(false), 1800);
    } catch {
      // Người dùng có thể tự chọn link bên dưới.
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </p>
      )}

      {/* TIỀN TỆ & TỶ GIÁ */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
          Tiền tệ & Tỷ giá quy đổi
        </h3>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Chọn tiền tệ hiển thị chính và tỷ giá quy đổi theo 1 EUR làm chuẩn.
        </p>
        <form onSubmit={handleSaveCurrencySettings} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Tiền tệ hiển thị chính
            </label>
            <select
              value={primaryCurrency}
              onChange={(e) => setPrimaryCurrency(e.target.value)}
              disabled={!isOwner}
              className="min-h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:max-w-xs"
            >
              <option value="EUR">EUR (€) - Euro</option>
              <option value="USD">USD ($) - Đô la Mỹ</option>
              <option value="CAD">CAD (CA$) - Đô la Canada</option>
              <option value="VND">VND (₫) - Việt Nam Đồng</option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                1 EUR = ? VND
              </label>
              <input
                type="number"
                step="any"
                min="1"
                disabled={!isOwner}
                value={rates.VND}
                onChange={(e) => setRates((r) => ({ ...r, VND: e.target.value }))}
                className="min-h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                1 EUR = ? USD
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                disabled={!isOwner}
                value={rates.USD}
                onChange={(e) => setRates((r) => ({ ...r, USD: e.target.value }))}
                className="min-h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                1 EUR = ? CAD
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                disabled={!isOwner}
                value={rates.CAD}
                onChange={(e) => setRates((r) => ({ ...r, CAD: e.target.value }))}
                className="min-h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
              />
            </div>
          </div>

          {rateMessage && (
            <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              {rateMessage}
            </p>
          )}

          {isOwner && (
            <button
              type="submit"
              disabled={savingRates}
              className="min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {savingRates ? "Đang lưu..." : "Lưu tiền tệ & tỷ giá"}
            </button>
          )}
        </form>
      </section>
      {/* Thông tin nhà & mã mời dự phòng */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <HomeIcon className="h-5 w-5 text-blue-600" />
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">Nhà của bạn</h3>
        </div>

        {isOwner ? (
          <form onSubmit={handleSaveName} className="mb-4 flex flex-col gap-2 sm:flex-row">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              className="min-h-11 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-base font-semibold outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
              aria-label="Tên nhà"
            />
            <button
              type="submit"
              disabled={savingName || !name.trim() || name.trim() === family.name}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {savingName ? "Đang lưu…" : "Lưu tên nhà"}
            </button>
          </form>
        ) : (
          <p className="mb-4 text-lg font-bold text-zinc-900 dark:text-zinc-100">{family.name}</p>
        )}

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <Users className="h-4 w-4" />
            <span>{members.length} thành viên</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <KeyRound className="h-4 w-4" />
            <span>Mã nhà (dự phòng):</span>
            <code className="rounded-lg bg-zinc-100 px-2 py-0.5 font-mono font-bold tracking-wider text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
              {family.inviteCode}
            </code>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="min-h-11 min-w-11 rounded-lg p-2 text-zinc-500 transition-colors hover:text-blue-600 dark:hover:text-blue-400"
              title="Sao chép mã nhà"
              aria-label="Sao chép mã nhà"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
          Cách dễ nhất là gửi <strong className="font-semibold text-zinc-600 dark:text-zinc-300">link mời</strong>{" "}
          bên dưới — người nhận chỉ cần mở link và đặt PIN. Mã nhà chỉ dùng khi không mở được link.
        </p>
      </div>

      {/* Thành viên + link mời */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
              <UserPlus className="h-5 w-5 text-blue-600" />
              Thành viên &amp; lời mời
            </h3>
            <span className="mt-0.5 block text-xs text-zinc-400">
              {isOwner ? "Chỉ chủ nhà quản lý" : "Chỉ chủ nhà mời/lưu trữ thành viên"}
            </span>
          </div>
          {isOwner && onOpenAddMember && (
            <button
              type="button"
              onClick={onOpenAddMember}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-bold text-white shadow-sm shadow-blue-500/20 transition-colors hover:bg-blue-700"
            >
              <UserPlus className="h-4 w-4" />
              Thêm thành viên
            </button>
          )}
        </div>

        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:flex-nowrap">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-xl dark:bg-zinc-800">
                {member.avatar || "🙂"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-zinc-800 dark:text-zinc-100">
                  {member.name}
                </p>
                <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  @{member.username} · {ROLE_LABELS[member.role] ?? member.role}
                </p>
              </div>
              {isOwner && (
                <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:flex-nowrap">
                  <button
                    type="button"
                    onClick={() => setInviteMember(member)}
                    className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50"
                  >
                    <Link2 className="h-4 w-4" />
                    Link mời
                  </button>
                  {member.username !== currentUsername && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberError("");
                        setPinDialog({ kind: "reset", member });
                      }}
                      title={`Tạo link để ${member.name} tự đặt lại PIN`}
                      aria-label={`Đặt lại PIN cho ${member.name}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-400"
                    >
                      <KeyRound className="h-4 w-4" />
                    </button>
                  )}
                  {member.role !== "OWNER" && member.username !== currentUsername && (
                    <button
                      type="button"
                      onClick={() => {
                        setMemberError("");
                        setArchiveMember(member);
                      }}
                      title={`Lưu trữ ${member.name} (không xoá dữ liệu)`}
                      aria-label={`Lưu trữ ${member.name}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-950/40 dark:hover:text-amber-400"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>

        {memberError && (
          <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
            {memberError}
          </p>
        )}

        {isOwner && archivedMembers.length > 0 && (
          <details className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-3 dark:border-zinc-800 dark:bg-zinc-800/30">
            <summary className="flex min-h-11 cursor-pointer select-none items-center text-sm font-bold text-zinc-600 dark:text-zinc-300">
              Đã lưu trữ ({archivedMembers.length})
            </summary>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Không đăng nhập được. Giao dịch và ví vẫn giữ nguyên; khoản định kỳ đã tạm dừng sẽ
              chạy lại khi khôi phục.
            </p>
            <ul className="mt-2 divide-y divide-zinc-200/70 dark:divide-zinc-700/60">
              {archivedMembers.map((member) => (
                <li key={member.id} className="flex items-center gap-2 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-200/70 text-base dark:bg-zinc-700/60">
                    {member.avatar || "🙂"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-zinc-600 dark:text-zinc-300">
                      {member.name}
                    </p>
                    <p className="truncate font-mono text-xs text-zinc-400">@{member.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPinDialog({ kind: "restore", member })}
                    className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Khôi phục
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}

        <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {isOwner
            ? "Link mời dùng một lần, hết hạn sau 7 ngày. Mở “Link mời” mỗi lần sẽ tạo link mới và làm link cũ hết hiệu lực. Người nhận mở link, đặt PIN là vào ngay; thiết bị đó được ghi nhớ 1 năm."
            : "Bạn vẫn xem được thành viên trong nhà. Việc mời, đặt lại PIN và lưu trữ thành viên do chủ nhà thực hiện."}
        </p>
      </div>

      {/* Đổi PIN của chính mình */}
      {currentMemberId && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
            <KeyRound className="h-5 w-5 text-blue-600" />
            Đổi PIN của tôi
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Cần nhập PIN hiện tại. PIN mới 6–12 chữ số; thiết bị đang dùng không bị đăng xuất.
          </p>
          <form onSubmit={handleChangeOwnPin} className="mt-3 grid gap-2 sm:grid-cols-3">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="PIN hiện tại"
              aria-label="PIN hiện tại"
              className="min-h-11 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="PIN mới (6–12 số)"
              aria-label="PIN mới"
              className="min-h-11 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
            />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="Nhập lại PIN mới"
              aria-label="Nhập lại PIN mới"
              className="min-h-11 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
            />
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={pinSaving}
                className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-base font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 sm:min-h-11 sm:text-sm"
              >
                {pinSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                {pinSaving ? "Đang lưu…" : "Đổi PIN"}
              </button>
            </div>
          </form>
          {pinError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
              {pinError}
            </p>
          )}
          {pinMessage && (
            <p role="status" className="mt-2 text-sm font-semibold text-emerald-600">
              {pinMessage}
            </p>
          )}
        </div>
      )}

      {/* Thiết bị đăng nhập 1 chạm */}
      <DeviceManager />

      {/* Xuất dữ liệu — chỉ chủ nhà */}
      {isOwner && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-4">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
                <Download className="h-5 w-5 text-blue-600" />
                Tải toàn bộ dữ liệu của nhà
              </h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                Tệp JSON gồm ví, giao dịch, khoản định kỳ, danh mục và thành viên. Không bao gồm mã
                PIN. Cần nhập lại PIN; lần tải được ghi vào nhật ký của nhà.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPinDialog({ kind: "export" })}
              className="flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 sm:w-auto"
            >
              <Download className="h-4 w-4" />
              Tải JSON
            </button>
          </div>
        </div>
      )}

      {/* Vùng nguy hiểm — chỉ chủ nhà */}
      {isOwner && (
        <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4 dark:border-red-900/50 dark:bg-red-950/20 sm:p-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-red-700 dark:text-red-300">
            <ShieldAlert className="h-5 w-5" />
            Xoá vĩnh viễn dữ liệu của nhà
          </h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-red-600/80 dark:text-red-400/80">
            Hành động này xoá toàn bộ ví, giao dịch, khoản định kỳ, cảnh báo và thành viên. Không
            thể hoàn tác. Hãy tải bản sao lưu ở trên trước khi xoá. Cần gõ đúng tên nhà và nhập PIN.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={`Gõ "${family.name}" để xác nhận`}
              className="min-h-11 flex-1 rounded-xl border border-red-200 bg-white px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-red-500/30 dark:border-red-900/60 dark:bg-zinc-900 sm:text-sm"
              aria-label="Gõ tên nhà để xác nhận xoá"
            />
            <button
              type="button"
              onClick={() => {
                setError("");
                setPinDialog({ kind: "delete" });
              }}
              disabled={confirmName.trim() !== family.name}
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-11"
            >
              <Trash2 className="h-4 w-4" />
              Xoá toàn bộ dữ liệu
            </button>
          </div>

          {error && (
            <p role="alert" className="mt-2 text-sm font-semibold text-red-600">
              {error}
            </p>
          )}
        </div>
      )}

      {/* Liên kết công khai */}
      <div className="flex flex-wrap items-center gap-x-1 px-1 text-xs text-zinc-400">
        <Link
          href="/gioi-thieu"
          className="inline-flex min-h-11 items-center font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          Giới thiệu
        </Link>
        <span aria-hidden="true">·</span>
        <Link
          href="/dieu-khoan"
          className="inline-flex min-h-11 items-center font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          Điều khoản
        </Link>
        <span aria-hidden="true">·</span>
        <Link
          href="/bao-mat"
          className="inline-flex min-h-11 items-center font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          Bảo mật
        </Link>
      </div>

      {archiveMember && (
        <ArchiveMemberModal
          member={archiveMember}
          onClose={() => setArchiveMember(null)}
          onArchived={() => {
            setArchiveMember(null);
            void loadArchived();
            onMembersChanged?.();
          }}
        />
      )}

      {/* Hộp thoại link mời */}
      {inviteMember && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setInviteMember(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Mời thành viên"
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
                Mời thành viên
              </h3>
              <button
                type="button"
                onClick={() => setInviteMember(null)}
                className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <InviteLinkPanel
              key={inviteMember.id}
              memberId={inviteMember.id}
              memberName={inviteMember.name}
              memberUsername={inviteMember.username}
              memberAvatar={inviteMember.avatar}
            />
          </div>
        </div>
      )}

      {/* Hộp thoại nhập PIN cho thao tác nhạy cảm */}
      {pinDialog && (
        <PinPromptModal
          title={
            pinDialog.kind === "export"
              ? "Tải toàn bộ dữ liệu"
              : pinDialog.kind === "delete"
                ? "Xoá vĩnh viễn dữ liệu của nhà"
                : pinDialog.kind === "restore"
                  ? `Khôi phục ${pinDialog.member.name}`
                  : `Đặt lại PIN cho ${pinDialog.member.name}`
          }
          description={
            pinDialog.kind === "export"
              ? "Nhập PIN hiện tại để xác nhận. Tệp chứa toàn bộ sổ của gia đình."
              : pinDialog.kind === "delete"
                ? `Bước cuối: nhập PIN để xoá "${family.name}". Không thể hoàn tác.`
                : pinDialog.kind === "restore"
                  ? "Thành viên sẽ đăng nhập lại được; khoản định kỳ đã tạm dừng sẽ chạy lại."
                  : "Tạo link dùng một lần để thành viên tự đặt PIN mới (hết hạn sau 3 ngày)."
          }
          confirmLabel={pinDialog.kind === "delete" ? "Xoá vĩnh viễn" : "Xác nhận"}
          danger={pinDialog.kind === "delete"}
          onClose={() => setPinDialog(null)}
          onConfirm={(pin) => {
            if (pinDialog.kind === "export") return handleExport(pin);
            if (pinDialog.kind === "delete") return handleDeleteFamily(pin);
            if (pinDialog.kind === "restore") return handleRestore(pinDialog.member, pin);
            return handleResetPin(pinDialog.member, pin);
          }}
        />
      )}

      {/* Link đặt lại PIN vừa tạo */}
      {resetResult && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setResetResult(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Link đặt lại PIN"
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
                  Link đặt lại PIN cho {resetResult.member.name}
                </h3>
                <p className="mt-0.5 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Dùng một lần · hết hạn sau {resetResult.days} ngày · gửi riêng cho đúng người.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetResult(null)}
                className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <code className="block break-all rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-mono text-xs leading-relaxed text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {resetResult.url}
            </code>
            <button
              type="button"
              onClick={() => void copyResetLink()}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-base font-bold text-white hover:bg-blue-700 sm:min-h-11 sm:text-sm"
            >
              {resetCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {resetCopied ? "Đã sao chép" : "Sao chép link"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
