"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Archive, Loader2, Repeat, Wallet, X } from "lucide-react";
import type { FamilyMember } from "./LoginModal";
import { formatMoney } from "@/lib/money";
import { useEscapeClose } from "@/lib/use-escape-close";

interface ArchiveMemberModalProps {
  member: FamilyMember;
  onClose: () => void;
  onArchived: () => void;
}

type PreviewData = {
  member: FamilyMember & { archivedAt?: string | null };
  accounts: { id: string; name: string; currency: string }[];
  transactionCount: number;
  scheduled: {
    id: string;
    title: string;
    type: string;
    amount: number;
    currency: string;
    active: boolean;
    next30Count: number;
  }[];
  impact30: { income: number; expense: number; net: number };
};

type ForecastMode = "pause" | "keep";

function eur(value: number): string {
  return formatMoney(Math.round(value * 100), "EUR");
}

/**
 * Xác nhận lưu trữ một thành viên.
 * Hiện rõ dữ liệu nào được giữ, dữ liệu nào rời khỏi dự báo trước khi làm.
 */
export const ArchiveMemberModal: React.FC<ArchiveMemberModalProps> = ({
  member,
  onClose,
  onArchived,
}) => {
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<ForecastMode>("pause");
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/members?preview=${member.id}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json.success) setPreview(json.data);
        else setError(json.error || "Không tải được dữ liệu của thành viên");
      })
      .catch(() => {
        if (!cancelled) setError("Lỗi kết nối");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [member.id]);

  const activeScheduled = preview?.scheduled.filter((s) => s.active) ?? [];
  const hasScheduled = activeScheduled.length > 0;

  const handleArchive = async () => {
    if (saving) return;
    if (!/^\d{4,12}$/.test(pin)) {
      setError("Nhập PIN hiện tại của bạn để xác nhận");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/members", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, forecast: mode, pin }),
      });
      const data = await res.json();
      if (data.success) {
        onArchived();
      } else {
        setError(data.error || "Không lưu trữ được thành viên");
        setPin("");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setSaving(false);
    }
  };

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(true, onClose, saving);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={saving ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Lưu trữ ${member.name}`}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-2xl dark:bg-amber-950/50">
              {member.avatar || "🙂"}
            </span>
            <div className="min-w-0">
              <h3 className="break-words text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
                Lưu trữ {member.name}?
              </h3>
              <p className="font-mono text-xs text-zinc-400">@{member.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Đóng"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Thành viên bị đăng xuất khỏi mọi thiết bị và không đăng nhập được nữa. Đây là{" "}
              <strong className="font-bold">lưu trữ</strong>, không xoá cứng — có thể khôi phục
              trong mục “Đã lưu trữ”.
            </span>
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Đang kiểm tra dữ liệu…
          </div>
        ) : preview ? (
          <div className="mt-4 space-y-3">
            {/* Dữ liệu được giữ */}
            <div className="space-y-2 rounded-2xl border border-zinc-200 p-3.5 text-sm dark:border-zinc-800">
              <div className="flex items-start gap-2">
                <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <p className="leading-relaxed text-zinc-600 dark:text-zinc-300">
                  <strong className="font-bold text-zinc-900 dark:text-zinc-100">
                    {preview.transactionCount} giao dịch
                  </strong>{" "}
                  vẫn giữ nguyên trong sổ, vẫn hiện tên người đã lưu trữ.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Archive className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <p className="leading-relaxed text-zinc-600 dark:text-zinc-300">
                  <strong className="font-bold text-zinc-900 dark:text-zinc-100">
                    {preview.accounts.length} ví
                  </strong>{" "}
                  vẫn giữ và vẫn tính vào tổng số dư.
                  {preview.accounts.length > 0 && (
                    <span className="text-zinc-400">
                      {" "}
                      ({preview.accounts.map((a) => a.name).join(", ")})
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Khoản định kỳ + dự báo */}
            {hasScheduled ? (
              <div className="rounded-2xl border border-zinc-200 p-3.5 dark:border-zinc-800">
                <p className="mb-2 flex items-center gap-2 text-sm font-bold text-zinc-800 dark:text-zinc-100">
                  <Repeat className="h-4 w-4 text-blue-600" />
                  {activeScheduled.length} khoản định kỳ đang hoạt động
                </p>
                <ul className="mb-3 space-y-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {activeScheduled.slice(0, 5).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{item.title}</span>
                      <span className="shrink-0 font-mono">
                        {item.type === "INCOME" ? "+" : item.type === "EXPENSE" ? "−" : ""}
                        {formatMoney(
                          Math.round(item.amount * 10 ** (item.currency === "VND" ? 0 : 2)),
                          item.currency
                        )}
                      </span>
                    </li>
                  ))}
                  {activeScheduled.length > 5 && (
                    <li className="text-zinc-400">… và {activeScheduled.length - 5} khoản khác</li>
                  )}
                </ul>

                <div className="space-y-2">
                  <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-700">
                    <input
                      type="radio"
                      name="forecast-mode"
                      checked={mode === "pause"}
                      onChange={() => setMode("pause")}
                      className="mt-1 h-4 w-4 shrink-0 accent-blue-600"
                    />
                    <span>
                      <span className="block font-bold text-zinc-900 dark:text-zinc-100">
                        Dừng trong dự báo
                      </span>
                      <span className="block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                        Các khoản này không còn được tính vào dòng tiền 30/90 ngày tới.
                      </span>
                    </span>
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-700">
                    <input
                      type="radio"
                      name="forecast-mode"
                      checked={mode === "keep"}
                      onChange={() => setMode("keep")}
                      className="mt-1 h-4 w-4 shrink-0 accent-blue-600"
                    />
                    <span>
                      <span className="block font-bold text-zinc-900 dark:text-zinc-100">
                        Vẫn giữ trong dự báo
                      </span>
                      <span className="block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                        Dự báo không đổi; khoản vẫn hiện tên người đã lưu trữ.
                      </span>
                    </span>
                  </label>
                </div>

                {mode === "pause" && (
                  <div className="mt-2 rounded-xl bg-zinc-50 px-3 py-2.5 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
                    Ước tính 30 ngày tới: thu nhập rời dự báo{" "}
                    <strong className="font-bold">{eur(preview.impact30.income)}</strong>, chi tiêu
                    rời dự báo{" "}
                    <strong className="font-bold">{eur(preview.impact30.expense)}</strong>. Số dư dự
                    báo cuối kỳ{" "}
                    <strong className="font-bold">
                      {preview.impact30.net >= 0 ? "giảm" : "tăng"}{" "}
                      {eur(Math.abs(preview.impact30.net))}
                    </strong>
                    .
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-2xl border border-zinc-200 p-3.5 text-sm leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                Không có khoản định kỳ nào gắn với thành viên này — dự báo sẽ không thay đổi.
              </p>
            )}

            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Khi khôi phục, thành viên đăng nhập lại được và các khoản định kỳ đã tạm dừng sẽ chạy
              lại. Ví vẫn giữ nguyên chủ ví cũ.
            </p>
          </div>
        ) : null}

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <label className="mt-3 block rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
          <span className="mb-0.5 block text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            Nhập PIN hiện tại của bạn để xác nhận
          </span>
          <input
            required
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            aria-label="PIN hiện tại"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
            placeholder="••••"
            className="min-h-11 w-full bg-transparent font-mono text-lg font-bold tracking-[0.4em] text-zinc-900 outline-none dark:text-zinc-50"
          />
        </label>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-12 rounded-xl bg-zinc-100 px-4 py-2 text-base font-semibold text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 sm:min-h-11 sm:text-sm"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={handleArchive}
            disabled={saving || loading || !preview || pin.length < 4}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-base font-bold text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-11 sm:text-sm"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
            {saving ? "Đang lưu trữ…" : "Lưu trữ thành viên"}
          </button>
        </div>
      </div>
    </div>
  );
};
