"use client";

import React, { useState } from "react";
import {
  Download,
  Copy,
  Check,
  ShieldAlert,
  Trash2,
  Users,
  Home as HomeIcon,
  KeyRound,
} from "lucide-react";

interface FamilySettingsProps {
  family: {
    id: string;
    name: string;
    inviteCode: string;
    currency: string;
    eurVndRate: number;
  };
  memberCount: number;
  isOwner: boolean;
  onFamilyNameSaved: () => void;
  onFamilyDeleted: () => void;
}

export const FamilySettings: React.FC<FamilySettingsProps> = ({
  family,
  memberCount,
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
      {/* Thông tin nhà & mã mời */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <HomeIcon className="w-4 h-4 text-blue-600" />
          <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">Nhà của bạn</h3>
        </div>

        <form onSubmit={handleSaveName} className="flex flex-col sm:flex-row gap-2 mb-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500/40"
            aria-label="Tên nhà"
          />
          <button
            type="submit"
            disabled={savingName || !name.trim() || name.trim() === family.name}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors"
          >
            {savingName ? "Đang lưu…" : "Lưu tên nhà"}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <Users className="w-4 h-4" />
            <span>{memberCount} thành viên</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
            <KeyRound className="w-4 h-4" />
            <span>Mã mời:</span>
            <code className="px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg font-mono font-bold tracking-wider text-zinc-900 dark:text-zinc-100">
              {family.inviteCode}
            </code>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="p-1.5 text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-colors"
              title="Sao chép mã mời"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <p className="text-xs text-zinc-400 mt-3">
          Người thân dùng mã mời này + tên đăng nhập + PIN để vào chung sổ. Mọi thành viên có
          quyền ngang nhau với dữ liệu của nhà.
        </p>
      </div>

      {/* Xuất dữ liệu */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Download className="w-4 h-4 text-blue-600" />
              Tải toàn bộ dữ liệu của nhà
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
              Tệp JSON gồm ví, giao dịch, khoản định kỳ, danh mục và thành viên. Không bao gồm
              mã PIN. Bạn có thể dùng tệp này để sao lưu hoặc chuyển sang ứng dụng khác.
            </p>
          </div>
          <a
            href="/api/family/export"
            download
            className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-xl text-xs sm:text-sm font-semibold transition-colors"
          >
            <Download className="w-4 h-4" />
            Tải JSON
          </a>
        </div>
      </div>

      {/* Vùng nguy hiểm */}
      <div className="bg-red-50/60 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 sm:p-5">
        <h3 className="font-bold text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          Xoá vĩnh viễn dữ liệu của nhà
        </h3>
        <p className="text-xs text-red-600/80 dark:text-red-400/80 mt-1 max-w-xl">
          Hành động này xoá toàn bộ ví, giao dịch, khoản định kỳ, cảnh báo và thành viên. Không
          thể hoàn tác. Hãy tải bản sao lưu ở trên trước khi xoá.
        </p>

        {!isOwner ? (
          <p className="mt-3 text-xs font-semibold text-red-700 dark:text-red-300">
            Chỉ chủ nhà mới có thể xoá toàn bộ dữ liệu.
          </p>
        ) : (
          <div className="mt-3 flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={`Gõ "${family.name}" để xác nhận`}
              className="flex-1 px-3 py-2 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/60 rounded-xl text-sm outline-none focus:ring-2 focus:ring-red-500/30"
              aria-label="Gõ tên nhà để xác nhận xoá"
            />
            <button
              type="button"
              onClick={handleDeleteFamily}
              disabled={deleting || confirmName.trim() !== family.name}
              className="flex items-center justify-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              {deleting ? "Đang xoá…" : "Xoá toàn bộ dữ liệu"}
            </button>
          </div>
        )}

        {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
      </div>
    </div>
  );
};
