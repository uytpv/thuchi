"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import { useEscapeClose } from "@/lib/use-escape-close";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" cho thao tác không thể hoàn tác (xoá, lưu trữ). */
  tone?: "danger" | "primary";
  /** Trả Promise: lỗi reject sẽ hiện ngay trong hộp thoại, không đóng. */
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Hộp thoại xác nhận dùng chung thay cho window.confirm.
 * Trên điện thoại trượt lên từ đáy màn hình, nút lớn dễ chạm; trên desktop là hộp giữa màn hình.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = "Xác nhận",
  cancelLabel = "Huỷ",
  tone = "danger",
  onConfirm,
  onCancel,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt lại trạng thái mỗi lần mở hộp thoại
    setBusy(false);
    setError("");
    const timer = window.setTimeout(() => cancelRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEscapeClose(open, onCancel, busy);

  if (!open) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setError("");
    setBusy(true);
    let ok = false;
    try {
      await onConfirm();
      ok = true;
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Có lỗi xảy ra, vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
    if (ok) onCancel();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      aria-describedby={description ? "confirm-dialog-desc" : undefined}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 p-5 pb-4 dark:border-zinc-800">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                tone === "danger"
                  ? "bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                  : "bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
              }`}
            >
              {tone === "danger" ? <AlertTriangle className="h-5 w-5" /> : <Check className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
                {title}
              </h2>
              {description && (
                <div
                  id="confirm-dialog-desc"
                  className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
                >
                  {description}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Đóng"
            className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5">
          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="min-h-12 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-base font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:min-h-11 sm:text-sm"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={busy}
              className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-base font-bold text-white shadow-md transition-colors disabled:opacity-60 sm:min-h-11 sm:text-sm ${
                tone === "danger"
                  ? "bg-red-600 shadow-red-500/20 hover:bg-red-700"
                  : "bg-blue-600 shadow-blue-500/20 hover:bg-blue-700"
              }`}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? "Đang xử lý…" : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
