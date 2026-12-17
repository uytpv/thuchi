"use client";

import React, { useEffect, useRef, useState } from "react";
import { KeyRound, Loader2, Lock, X } from "lucide-react";
import { useEscapeClose } from "@/lib/use-escape-close";

export type PinPromptResult = { ok: true } | { ok: false; error: string };

interface PinPromptModalProps {
  title: string;
  description?: string;
  confirmLabel?: string;
  /** Dùng màu đỏ cho thao tác không thể hoàn tác. */
  danger?: boolean;
  onConfirm: (pin: string) => Promise<PinPromptResult>;
  onClose: () => void;
}

/**
 * Nhập lại PIN hiện tại trước một thao tác nhạy cảm (xuất dữ liệu, lưu trữ,
 * tạo lời mời, xoá nhà…). PIN chỉ gửi lên máy chủ, không lưu ở trình duyệt.
 */
export const PinPromptModal: React.FC<PinPromptModalProps> = ({
  title,
  description,
  confirmLabel = "Xác nhận",
  danger = false,
  onConfirm,
  onClose,
}) => {
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(true, onClose, loading);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    const value = pin.trim();
    if (!/^\d{4,12}$/.test(value)) {
      setError("PIN phải là 4–12 chữ số");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await onConfirm(value);
      if (!result.ok) {
        setError(result.error);
        setPin("");
        inputRef.current?.focus();
        return;
      }
      onClose();
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      onClick={loading ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <form
        onSubmit={submit}
        className="my-auto w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                danger
                  ? "bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400"
                  : "bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"
              }`}
            >
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">{title}</h3>
              {description && (
                <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {description}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Đóng"
            className="-mr-1 -mt-1 rounded-full p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <label className="block rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
          <span className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            <Lock className="h-3 w-3" />
            PIN hiện tại của bạn
          </span>
          <input
            ref={inputRef}
            required
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
            placeholder="••••"
            className="h-10 w-full bg-transparent font-mono text-lg font-bold tracking-[0.4em] text-zinc-900 outline-none dark:text-zinc-50"
          />
        </label>

        {error && <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>}

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="min-h-11 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            Huỷ
          </button>
          <button
            type="submit"
            disabled={loading || pin.length < 4}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              danger ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Đang kiểm tra…" : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
