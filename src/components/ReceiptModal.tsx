"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Receipt,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ReceiptItemsEditor } from "./ReceiptItemsEditor";
import { useEscapeClose } from "@/lib/use-escape-close";
import { formatMoney, parseAmountToMinor } from "@/lib/money";
import { formatDDMMYYYY, isValidISODate } from "@/lib/dates";
import { RECEIPT_LIMITS } from "@/lib/receipt-parser";
import {
  readReceiptFiles,
  ReceiptCancelledError,
  type ReceiptReadController,
  type ReceiptSourceType,
} from "@/lib/receipt-client";
import {
  inspectRow,
  itemToRow,
  makeRow,
  type DraftRow,
} from "@/lib/receipt-draft";

export type ReceiptSummary = {
  id: string;
  itemCount: number;
  totalMinor: number;
  total: number;
  currency: string;
};

export type ReceiptItemDTO = {
  id: string;
  productId: string | null;
  productName: string | null;
  rawName: string;
  quantity: number | null;
  unit: string | null;
  unitPriceMinor: number | null;
  amountMinor: number;
  sortOrder: number;
};

export type ReceiptDTO = {
  id: string;
  transactionId: string;
  storeName: string | null;
  receiptDate: string | null;
  totalMinor: number;
  total: number;
  currency: string;
  sourceType: string;
  createdAt: string;
  updatedAt: string;
  items: ReceiptItemDTO[];
};

export interface ReceiptModalTransaction {
  id: string;
  title: string;
  amount: number;
  amountMinor?: number;
  currency: string;
  actualDate?: string | null;
  expectedDate?: string | null;
  receipt?: ReceiptSummary | null;
}

interface ReceiptModalProps {
  transaction: ReceiptModalTransaction;
  onClose: () => void;
  onSaved: (transactionId: string, receipt: ReceiptDTO | null) => void;
}

const SOURCE_META: Record<
  ReceiptSourceType,
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  IMAGE: { label: "Ảnh (OCR trên thiết bị)", Icon: ImageIcon },
  PDF: { label: "PDF", Icon: FileText },
  CSV: { label: "CSV", Icon: FileSpreadsheet },
  MANUAL: { label: "Nhập tay", Icon: Pencil },
};

function asSourceType(value: unknown): ReceiptSourceType {
  return value === "IMAGE" || value === "PDF" || value === "CSV" || value === "MANUAL"
    ? value
    : "MANUAL";
}

function displayDate(value?: string | null): string {
  if (!value) return "";
  const iso = value.slice(0, 10);
  return isValidISODate(iso) ? formatDDMMYYYY(iso) : value;
}

function signedMoney(minor: number, currency: string): string {
  const sign = minor > 0 ? "+" : minor < 0 ? "-" : "";
  return `${sign}${formatMoney(Math.abs(minor), currency)}`;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  onClose,
  onSaved,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadNonce, setLoadNonce] = useState(0);
  const [hasEditor, setHasEditor] = useState(false);
  const [savedReceipt, setSavedReceipt] = useState<ReceiptDTO | null>(null);

  const [storeName, setStoreName] = useState("");
  const [receiptDate, setReceiptDate] = useState("");
  const [sourceType, setSourceType] = useState<ReceiptSourceType>("MANUAL");
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [attempted, setAttempted] = useState(false);

  const [reading, setReading] = useState(false);
  const [readProgress, setReadProgress] = useState("");
  const [readError, setReadError] = useState("");
  const [readErrors, setReadErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const readControllerRef = useRef<ReceiptReadController | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmMismatch, setConfirmMismatch] = useState(false);
  const [duplicateConfirm, setDuplicateConfirm] = useState<{
    title: string;
    date: string | null;
    transactionId: string | null;
  } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const busy = loading || saving || reading || deleting;

  const handleClose = () => {
    if (busy) return;
    onClose();
  };

  useEscapeClose(true, handleClose, busy);

  // Tải chi tiết bill đã lưu (nếu có).
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/transactions/${transaction.id}/receipt`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok || !json?.success) {
          setLoadError(
            (json && typeof json.error === "string" && json.error) ||
              "Không tải được chi tiết bill."
          );
          return;
        }
        const data = json.data as ReceiptDTO | null;
        if (data) {
          setSavedReceipt(data);
          setHasEditor(true);
          setStoreName(data.storeName ?? "");
          setReceiptDate(data.receiptDate ?? "");
          setSourceType(asSourceType(data.sourceType));
          setRows(data.items.map((item) => itemToRow(item, data.currency || transaction.currency)));
        }
      } catch {
        if (active) setLoadError("Lỗi kết nối khi tải chi tiết bill.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [transaction.id, transaction.currency, loadNonce]);

  // Gợi ý tên món từ các bill đã lưu của chính nhà này.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/products", { cache: "no-store" });
        const json = await res.json().catch(() => null);
        if (!active || !res.ok || !json?.success || !Array.isArray(json.data)) return;
        const names = new Set<string>();
        for (const product of json.data as Array<{ name?: unknown; aliases?: unknown }>) {
          const aliases = Array.isArray(product.aliases) ? product.aliases : [];
          for (const alias of aliases) {
            const value = String(alias).trim();
            if (value) names.add(value);
          }
          if (
            aliases.length === 0 &&
            typeof product.name === "string" &&
            product.name.trim()
          ) {
            names.add(product.name.trim());
          }
        }
        setSuggestions(Array.from(names).slice(0, 500));
      } catch {
        // Không có gợi ý vẫn nhập tay bình thường.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const txAmountMinor = useMemo(() => {
    if (typeof transaction.amountMinor === "number") return transaction.amountMinor;
    return parseAmountToMinor(String(transaction.amount), transaction.currency) ?? 0;
  }, [transaction.amountMinor, transaction.amount, transaction.currency]);

  const txDate = transaction.actualDate ?? transaction.expectedDate ?? null;

  const inspected = useMemo(
    () => rows.map((row, index) => inspectRow(row, index, transaction.currency)),
    [rows, transaction.currency]
  );

  const totalMinor = useMemo(
    () => inspected.reduce((sum, item) => sum + (item.amountMinor ?? 0), 0),
    [inspected]
  );

  const diffMinor = totalMinor - txAmountMinor;

  const clearTransient = () => {
    setFormError("");
    setConfirmMismatch(false);
    setDuplicateConfirm(null);
    setAttempted(false);
  };

  const handleStoreNameChange = (value: string) => {
    clearTransient();
    setStoreName(value);
  };

  const handleReceiptDateChange = (value: string) => {
    clearTransient();
    setReceiptDate(value);
  };

  const handleRowChange = (key: string, patch: Partial<Omit<DraftRow, "key">>) => {
    clearTransient();
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const handleAddRow = () => {
    if (rows.length >= RECEIPT_LIMITS.maxItems) return;
    clearTransient();
    setRows((prev) =>
      prev.length >= RECEIPT_LIMITS.maxItems ? prev : [...prev, makeRow()]
    );
  };

  const handleRemoveRow = (key: string) => {
    clearTransient();
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.key !== key)));
  };

  const startManual = () => {
    setReadError("");
    setReadErrors([]);
    clearTransient();
    setHasEditor(true);
    setSourceType("MANUAL");
    setStoreName("");
    setReceiptDate("");
    setRows([makeRow()]);
  };

  const handleCancelRead = () => {
    const controller = readControllerRef.current;
    if (!controller) return;
    controller.cancelled = true;
    controller.cancel?.();
    setReadProgress("Đang hủy đọc…");
  };

  const handleFiles = async (fileList: FileList | null) => {
    setReadError("");
    setReadErrors([]);
    const files = Array.from(fileList ?? []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (files.length === 0) return;

    clearTransient();
    const controller: ReceiptReadController = { cancelled: false };
    readControllerRef.current = controller;
    setReading(true);
    setReadProgress("Đang chuẩn bị đọc file…");

    try {
      const result = await readReceiptFiles(
        files,
        transaction.currency,
        setReadProgress,
        controller
      );
      if (controller.cancelled) throw new ReceiptCancelledError();
      setReadErrors(result.errors);
      if (result.items.length > 0) {
        setHasEditor(true);
        setSourceType(result.sourceType);
        setStoreName(result.storeName ?? "");
        setReceiptDate(result.receiptDate ?? "");
        setRows(result.items.map((item) => itemToRow(item, transaction.currency)));
      } else {
        setReadError(
          result.errors.length > 0
            ? "Không đọc được món nào từ file. Hãy thử file/ảnh rõ hơn hoặc nhập tay từng món."
            : "Không đọc được món nào. Hãy nhập tay từng món."
        );
      }
    } catch (error) {
      if (error instanceof ReceiptCancelledError || controller.cancelled) {
        setReadError("Đã hủy đọc file. Chưa có gì được lưu.");
      } else {
        setReadError(error instanceof Error ? error.message : "Không đọc được file.");
      }
    } finally {
      readControllerRef.current = null;
      setReading(false);
    }
  };

  const submitReceipt = async (confirmDuplicate: boolean) => {
    if (saving) return;
    setSaving(true);
    setFormError("");
    try {
      const items = inspected
        .map((item) => item.parsed)
        .filter((item): item is NonNullable<typeof item> => item !== null);
      const res = await fetch(`/api/transactions/${transaction.id}/receipt`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName: storeName.trim() || null,
          receiptDate: receiptDate || null,
          currency: transaction.currency,
          sourceType,
          items,
          confirmDuplicate,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 409 && json?.code === "DUPLICATE_RECEIPT") {
        const dup = (json.duplicateOf ?? {}) as {
          title?: unknown;
          date?: unknown;
          transactionId?: unknown;
        };
        setDuplicateConfirm({
          title: typeof dup.title === "string" && dup.title ? dup.title : "giao dịch khác",
          date: typeof dup.date === "string" ? dup.date : null,
          transactionId: typeof dup.transactionId === "string" ? dup.transactionId : null,
        });
        return;
      }
      if (!res.ok || !json?.success) {
        setFormError(
          (json && typeof json.error === "string" && json.error) ||
            "Không lưu được chi tiết bill."
        );
        return;
      }
      onSaved(transaction.id, json.data as ReceiptDTO);
      onClose();
    } catch {
      setFormError("Lỗi kết nối khi lưu chi tiết bill. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = () => {
    if (busy) return;
    setAttempted(true);
    setFormError("");
    if (rows.length === 0) {
      setFormError("Bill cần có ít nhất một món.");
      return;
    }
    if (rows.length > RECEIPT_LIMITS.maxItems) {
      setFormError(`Bill có quá nhiều món (tối đa ${RECEIPT_LIMITS.maxItems}).`);
      return;
    }
    const errors = inspected.flatMap((item) => item.errors);
    if (errors.length > 0) {
      setFormError(
        errors.slice(0, 3).join(" ") +
          (errors.length > 3 ? ` (và ${errors.length - 3} lỗi khác)` : "")
      );
      return;
    }
    if (totalMinor <= 0) {
      setFormError("Tổng các món phải lớn hơn 0.");
      return;
    }
    if (Math.abs(diffMinor) > 1) {
      setConfirmMismatch(true);
      setDuplicateConfirm(null);
      return;
    }
    void submitReceipt(false);
  };

  const handleDeleteReceipt = async () => {
    if (deleting) return;
    setDeleting(true);
    setFormError("");
    try {
      const res = await fetch(`/api/transactions/${transaction.id}/receipt`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setDeleteConfirm(false);
        setFormError(json?.error || "Không xóa được chi tiết bill.");
        return;
      }
      onSaved(transaction.id, null);
      onClose();
    } catch {
      setDeleteConfirm(false);
      setFormError("Lỗi kết nối khi xóa chi tiết bill. Vui lòng thử lại.");
    } finally {
      setDeleting(false);
    }
  };

  const SourceIcon = SOURCE_META[sourceType].Icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => {
        if (!busy) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết bill"
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                <Receipt className="h-4 w-4" />
              </span>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
                Chi tiết bill
              </h2>
              {hasEditor && (
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  <SourceIcon className="h-3 w-3" />
                  {SOURCE_META[sourceType].label}
                </span>
              )}
            </div>
            <p className="mt-1.5 break-words text-sm font-semibold leading-relaxed text-zinc-700 dark:text-zinc-200">
              {transaction.title} · {formatMoney(txAmountMinor, transaction.currency)}
              {txDate ? ` · Ngày giao dịch ${displayDate(txDate)}` : ""}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Chi tiết bill chỉ để phân tích, không thay đổi số tiền giao dịch.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={busy}
            aria-label="Đóng"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,.csv"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
              <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
                Đang tải chi tiết bill…
              </p>
            </div>
          ) : loadError ? (
            <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              <p className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {loadError}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoadError("");
                    setLoading(true);
                    setLoadNonce((n) => n + 1);
                  }}
                  className="min-h-11 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300"
                >
                  Thử lại
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={busy}
                  className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : hasEditor ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Đọc lại từ file khác sẽ thay bảng món bên dưới sau khi đọc xong; file lỗi không
                  làm mất dữ liệu đang nhập.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={reading || saving || deleting}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-semibold text-zinc-700 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-900 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                >
                  <Upload className="h-4 w-4" />
                  Tải file khác
                </button>
              </div>

              {reading && (
                <div className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="flex items-center gap-2 text-sm font-semibold text-blue-800 dark:text-blue-200">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    {readProgress}
                  </p>
                  <button
                    type="button"
                    onClick={handleCancelRead}
                    className="min-h-11 w-full rounded-xl border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-900 dark:bg-zinc-900 dark:text-blue-300 sm:w-auto"
                  >
                    Hủy đọc
                  </button>
                </div>
              )}

              {!reading && readError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
                >
                  <p className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    {readError}
                  </p>
                  {readErrors.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-6 text-xs">
                      {readErrors.slice(0, 6).map((message, idx) => (
                        <li key={`${idx}-${message}`}>{message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <ReceiptItemsEditor
                currency={transaction.currency}
                transactionDate={txDate}
                txAmountMinor={txAmountMinor}
                rows={rows}
                inspected={inspected}
                totalMinor={totalMinor}
                diffMinor={diffMinor}
                storeName={storeName}
                receiptDate={receiptDate}
                suggestions={suggestions}
                attempted={attempted}
                readErrors={readErrors}
                disabled={saving || deleting}
                onStoreNameChange={handleStoreNameChange}
                onReceiptDateChange={handleReceiptDateChange}
                onRowChange={handleRowChange}
                onAddRow={handleAddRow}
                onRemoveRow={handleRemoveRow}
                onDismissReadErrors={() => setReadErrors([])}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-5 text-center dark:border-zinc-700 dark:bg-zinc-950/30">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <Receipt className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Giao dịch này chưa có chi tiết món
                </p>
                <p className="mx-auto mt-1 max-w-lg text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Tải ảnh, PDF hoặc CSV hóa đơn để đọc các món, hoặc tự nhập từng món. Bạn luôn
                  kiểm tra lại trước khi lưu.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={reading}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-base font-bold text-white shadow-md shadow-blue-500/20 transition-colors hover:bg-blue-700 disabled:opacity-50 sm:min-h-11 sm:text-sm"
                  >
                    <Upload className="h-4 w-4" />
                    Tải bill lên
                  </button>
                  <button
                    type="button"
                    onClick={startManual}
                    disabled={reading}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-5 py-3 text-base font-bold text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 sm:min-h-11 sm:text-sm"
                  >
                    + Nhập tay từng món
                  </button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Nhận JPG, PNG, WEBP, PDF, CSV · tối đa 10 MB/file · tối đa 4 ảnh cùng một bill.
                  <br />
                  File được đọc ngay trên thiết bị; file gốc không được tải lên máy chủ hay lưu lại.
                </p>
              </div>

              {reading && (
                <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="flex items-center gap-2 text-sm font-semibold text-blue-800 dark:text-blue-200">
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    {readProgress}
                  </p>
                  <button
                    type="button"
                    onClick={handleCancelRead}
                    className="min-h-11 w-full rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-900 dark:bg-zinc-900 dark:text-blue-300 sm:w-auto"
                  >
                    Hủy đọc
                  </button>
                </div>
              )}

              {!reading && readError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
                >
                  <p className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    {readError}
                  </p>
                  {readErrors.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-6 text-xs">
                      {readErrors.slice(0, 6).map((message, idx) => (
                        <li key={`${idx}-${message}`}>{message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {!loading && !loadError && (
          <div className="border-t border-zinc-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-zinc-800 sm:p-5">
            {deleteConfirm ? (
              <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-4 dark:border-red-900/60 dark:bg-red-950/30">
                <p className="text-sm font-bold text-red-800 dark:text-red-300">
                  Xóa toàn bộ chi tiết bill?
                </p>
                <p className="text-sm leading-relaxed text-red-700 dark:text-red-300/90">
                  Giao dịch &quot;{transaction.title}&quot; vẫn được giữ nguyên; chỉ danh sách món
                  của bill bị xóa và không thể khôi phục.
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm(false)}
                    disabled={deleting}
                    className="min-h-11 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteReceipt()}
                    disabled={deleting}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deleting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    {deleting ? "Đang xóa…" : "Xóa chi tiết bill"}
                  </button>
                </div>
              </div>
            ) : confirmMismatch ? (
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Tổng món lệch {signedMoney(diffMinor, transaction.currency)} so với giao dịch
                </p>
                <p className="text-sm leading-relaxed text-amber-800 dark:text-amber-200/90">
                  Có thể bill gồm món bạn không muốn tính hoặc bạn đã nhập thiếu. Vẫn lưu chi tiết
                  bill? Số tiền giao dịch sẽ không thay đổi.
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmMismatch(false)}
                    disabled={saving}
                    className="min-h-11 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Quay lại sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmMismatch(false);
                      void submitReceipt(false);
                    }}
                    disabled={saving}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Vẫn lưu
                  </button>
                </div>
              </div>
            ) : duplicateConfirm ? (
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Bill có vẻ đã được nhập trước đó
                </p>
                <p className="text-sm leading-relaxed text-amber-800 dark:text-amber-200/90">
                  Bill này trùng với giao dịch &quot;{duplicateConfirm.title}&quot;
                  {duplicateConfirm.date ? ` ngày ${displayDate(duplicateConfirm.date)}` : ""}.
                  Vẫn lưu cho giao dịch hiện tại?
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setDuplicateConfirm(null)}
                    disabled={saving}
                    className="min-h-11 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDuplicateConfirm(null);
                      void submitReceipt(true);
                    }}
                    disabled={saving}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Vẫn lưu
                  </button>
                </div>
              </div>
            ) : hasEditor ? (
              <>
                {formError && (
                  <p
                    role="alert"
                    className="mb-3 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold leading-relaxed text-red-700 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    {savedReceipt && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError("");
                          setConfirmMismatch(false);
                          setDuplicateConfirm(null);
                          setDeleteConfirm(true);
                        }}
                        disabled={busy}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40 sm:w-auto"
                      >
                        <Trash2 className="h-4 w-4" />
                        Xóa toàn bộ chi tiết bill
                      </button>
                    )}
                  </div>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={handleClose}
                      disabled={busy}
                      className="min-h-11 rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveClick}
                      disabled={busy || rows.length === 0}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-colors hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      {saving ? "Đang lưu…" : "Lưu chi tiết"}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={busy}
                  className="min-h-11 rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Đóng
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
