"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Download,
  Home as HomeIcon,
  KeyRound,
  Link2,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { FamilyMember } from "./LoginModal";
import { InviteLinkPanel } from "./InviteLinkPanel";
import { DeviceManager } from "./DeviceManager";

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
  onFamilyNameSaved: () => void;
  onFamilyDeleted: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Chủ nhà",
  ADULT: "Người lớn",
  PARENT: "Bố / Mẹ",
  CHILD: "Con cái",
  BUSINESS: "Quán",
  OTHER: "Khác",
};

export const FamilySettings: React.FC<FamilySettingsProps> = ({
  family,
  members,
  isOwner,
  onFamilyNameSaved,
  onFamilyDeleted,
}) => {
  const [name, setName] = useState(family.name);
  const [savingName, setSavingName] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [inviteMember, setInviteMember] = useState<FamilyMember | null>(null);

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

  const handleDeleteFamily = async () => {
    if (deleting) return;
    const typed = confirmName.trim();
    if (typed !== family.name) {
      setError("Hãy gõ đúng tên nhà để xác nhận.");
      return;
    }
    const first = window.confirm(
      `Xoá VĨNH VIỄN toàn bộ dữ liệu của "${family.name}"?\n\nMọi ví, giao dịch, khoản định kỳ và thành viên sẽ bị xoá và KHÔNG THỂ khôi phục.\n\nBấm OK để tiếp tục bước xác nhận cuối.`
    );
    if (!first) return;

    const second = window.confirm(
      "Đây là bước xác nhận cuối cùng. Bạn có chắc chắn muốn xoá toàn bộ dữ liệu?"
    );
    if (!second) return;

    setDeleting(true);
    setError("");
    try {
      const res = await fetch("/api/family", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmName: typed }),
      });
      const data = await res.json();
      if (data.success) {
        onFamilyDeleted();
      } else {
        setError(data.error || "Không xoá được dữ liệu");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Thông tin nhà & mã mời dự phòng */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <HomeIcon className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Nhà của bạn</h3>
        </div>

        <form onSubmit={handleSaveName} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-zinc-700 dark:bg-zinc-800"
            aria-label="Tên nhà"
          />
          <button
            type="submit"
            disabled={savingName || !name.trim() || name.trim() === family.name}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {savingName ? "Đang lưu…" : "Lưu tên nhà"}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <Users className="h-4 w-4" />
            <span>{members.length} thành viên</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <KeyRound className="h-4 w-4" />
            <span>Mã nhà (dự phòng):</span>
            <code className="rounded-lg bg-zinc-100 px-2 py-0.5 font-mono font-bold tracking-wider text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
              {family.inviteCode}
            </code>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:text-blue-600 dark:hover:text-blue-400"
              title="Sao chép mã nhà"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-zinc-400">
          Cách dễ nhất là gửi <strong className="font-semibold text-zinc-500 dark:text-zinc-300">link mời</strong>{" "}
          bên dưới — người nhận chỉ cần mở link và đặt PIN. Mã nhà chỉ dùng khi không mở được link.
        </p>
      </div>

      {/* Thành viên + link mời */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-100">
            <UserPlus className="h-4 w-4 text-blue-600" />
            Thành viên &amp; lời mời
          </h3>
          <span className="text-[11px] text-zinc-400">Ai trong nhà cũng mời được</span>
        </div>

        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-lg dark:bg-zinc-800">
                {member.avatar || "🙂"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-zinc-800 dark:text-zinc-100">
                  {member.name}
                </p>
                <p className="text-[10px] text-zinc-400">
                  @{member.username} · {ROLE_LABELS[member.role] ?? member.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteMember(member)}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50"
              >
                <Link2 className="h-3.5 w-3.5" />
                Link mời
              </button>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-[11px] text-zinc-400">
          Link mời dùng một lần, hết hạn sau 7 ngày. Mở “Link mời” mỗi lần sẽ tạo link mới và làm
          link cũ hết hiệu lực. Người nhận mở link, đặt PIN là vào ngay; thiết bị đó được ghi nhớ 1
          năm.
        </p>
      </div>

      {/* Thiết bị đăng nhập 1 chạm */}
      <DeviceManager />

      {/* Xuất dữ liệu */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-100">
              <Download className="h-4 w-4 text-blue-600" />
              Tải toàn bộ dữ liệu của nhà
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
              Tệp JSON gồm ví, giao dịch, khoản định kỳ, danh mục và thành viên. Không bao gồm mã
              PIN. Bạn có thể dùng tệp này để sao lưu hoặc chuyển sang ứng dụng khác.
            </p>
          </div>
          <a
            href="/api/family/export"
            download
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs font-semibold transition-colors hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            Tải JSON
          </a>
        </div>
      </div>

      {/* Vùng nguy hiểm */}
      <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4 dark:border-red-900/50 dark:bg-red-950/20 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-red-700 dark:text-red-300">
          <ShieldAlert className="h-4 w-4" />
          Xoá vĩnh viễn dữ liệu của nhà
        </h3>
        <p className="mt-1 max-w-xl text-xs text-red-600/80 dark:text-red-400/80">
          Hành động này xoá toàn bộ ví, giao dịch, khoản định kỳ, cảnh báo và thành viên. Không
          thể hoàn tác. Hãy tải bản sao lưu ở trên trước khi xoá.
        </p>

        {!isOwner ? (
          <p className="mt-3 text-xs font-semibold text-red-700 dark:text-red-300">
            Chỉ chủ nhà mới có thể xoá toàn bộ dữ liệu.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={`Gõ "${family.name}" để xác nhận`}
              className="flex-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-red-500/30 dark:border-red-900/60 dark:bg-zinc-900"
              aria-label="Gõ tên nhà để xác nhận xoá"
            />
            <button
              type="button"
              onClick={handleDeleteFamily}
              disabled={deleting || confirmName.trim() !== family.name}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? "Đang xoá…" : "Xoá toàn bộ dữ liệu"}
            </button>
          </div>
        )}

        {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
      </div>

      {/* Hộp thoại link mời */}
      {inviteMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setInviteMember(null)}
        >
          <div
            className="my-auto w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">Mời thành viên</h3>
              <button
                type="button"
                onClick={() => setInviteMember(null)}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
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
    </div>
  );
};
