"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { AmountInput } from "./AmountInput";
import { formatDDMMYYYY, isValidISODate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { RECEIPT_LIMITS } from "@/lib/receipt-parser";
import type { DraftRow, RowInspection } from "@/lib/receipt-draft";

interface ReceiptItemsEditorProps {
  currency: string;
  transactionDate: string | null;
  txAmountMinor: number;
  rows: DraftRow[];
  inspected: RowInspection[];
  totalMinor: number;
  diffMinor: number;
  storeName: string;
  receiptDate: string;
  suggestions: string[];
  attempted: boolean;
  readErrors: string[];
  disabled?: boolean;
  onStoreNameChange: (value: string) => void;
  onReceiptDateChange: (value: string) => void;
  onRowChange: (key: string, patch: Partial<Omit<DraftRow, "key">>) => void;
  onAddRow: () => void;
  onRemoveRow: (key: string) => void;
  onDismissReadErrors: () => void;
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

const inputBase =
  "w-full min-h-11 rounded-lg border bg-white px-2.5 py-2 text-base font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-900 dark:text-zinc-50 sm:min-h-10 sm:text-sm";
const inputOk = "border-zinc-200 dark:border-zinc-700";
const inputBad = "border-red-400 dark:border-red-500";

export const ReceiptItemsEditor: React.FC<ReceiptItemsEditorProps> = ({
  currency,
  transactionDate,
  txAmountMinor,
  rows,
  inspected,
  totalMinor,
  diffMinor,
  storeName,
  receiptDate,
  suggestions,
  attempted,
  readErrors,
  disabled,
  onStoreNameChange,
  onReceiptDateChange,
  onRowChange,
  onAddRow,
  onRemoveRow,
  onDismissReadErrors,
}) => {
  const matched = Math.abs(diffMinor) <= 1;
  const invalidCount = inspected.filter((item) => item.errors.length > 0).length;
  const dateMismatch = Boolean(
    receiptDate && transactionDate && receiptDate.slice(0, 10) !== transactionDate.slice(0, 10)
  );
  const canAdd = rows.length < RECEIPT_LIMITS.maxItems;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
        <div>
          <label
            htmlFor="receipt-store-name"
            className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300"
          >
            Tên cửa hàng (nếu có)
          </label>
          <input
            id="receipt-store-name"
            type="text"
            value={storeName}
            maxLength={120}
            disabled={disabled}
            onChange={(e) => onStoreNameChange(e.target.value)}
            placeholder="VD: PRISMA TUUSULA"
            className={`${inputBase} ${inputOk}`}
          />
        </div>
        <div>
          <label
            htmlFor="receipt-date"
            className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300"
          >
            Ngày trên bill (nếu có)
          </label>
          <input
            id="receipt-date"
            type="date"
            value={receiptDate}
            disabled={disabled}
            onChange={(e) => onReceiptDateChange(e.target.value)}
            className={`${inputBase} ${inputOk}`}
          />
        </div>
      </div>

      {dateMismatch && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Ngày trên bill ({displayDate(receiptDate)}) khác ngày giao dịch (
            {displayDate(transactionDate)}). Bạn vẫn có thể lưu bình thường.
          </span>
        </p>
      )}

      {readErrors.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Có {readErrors.length} cảnh báo khi đọc file - hãy kiểm tra kỹ các dòng bên dưới
            </p>
            <button
              type="button"
              onClick={onDismissReadErrors}
              aria-label="Ẩn cảnh báo đọc file"
              className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-amber-100 dark:hover:bg-amber-900/40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs leading-relaxed">
            {readErrors.slice(0, 8).map((message, idx) => (
              <li key={`${idx}-${message}`}>{message}</li>
            ))}
          </ul>
          {readErrors.length > 8 && <p className="mt-1 text-xs">… và {readErrors.length - 8} cảnh báo khác.</p>}
        </div>
      )}

      <div>
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Các món ({rows.length})
            </h3>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Sửa trực tiếp từng ô. Dòng giảm giá nhập thành tiền âm, ví dụ -0,50.
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
          <div className="hidden grid-cols-[minmax(0,1fr)_88px_76px_104px_112px_44px] gap-2 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-500 dark:bg-zinc-800/60 dark:text-zinc-400 sm:grid">
            <span>Tên món</span>
            <span>Số lượng</span>
            <span>Đơn vị</span>
            <span>Đơn giá</span>
            <span>Thành tiền</span>
            <span className="sr-only">Xóa dòng</span>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {rows.map((row, index) => {
              const state = inspected[index];
              const showMissing = attempted;
              const nameBad = Boolean(state?.invalid.name || (showMissing && state?.missing.name));
              const quantityBad = Boolean(state?.invalid.quantity);
              const unitBad = Boolean(state?.invalid.unit);
              const unitPriceBad = Boolean(state?.invalid.unitPrice);
              const amountBad = Boolean(
                state?.invalid.amount || (showMissing && state?.missing.amount)
              );
              const inlineError = state?.liveError;

              return (
                <div key={row.key} className="bg-white p-3 dark:bg-zinc-900 sm:px-3 sm:py-2.5">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_88px_76px_104px_112px_44px] sm:items-start">
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor={`receipt-name-${row.key}`}
                        className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300 sm:hidden"
                      >
                        Tên món
                      </label>
                      <input
                        id={`receipt-name-${row.key}`}
                        type="text"
                        value={row.rawName}
                        maxLength={RECEIPT_LIMITS.maxNameLength}
                        list="receipt-product-suggestions"
                        disabled={disabled}
                        onChange={(e) => onRowChange(row.key, { rawName: e.target.value })}
                        placeholder="Tên món"
                        className={`${inputBase} ${nameBad ? inputBad : inputOk}`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`receipt-qty-${row.key}`}
                        className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300 sm:hidden"
                      >
                        Số lượng
                      </label>
                      <input
                        id={`receipt-qty-${row.key}`}
                        type="text"
                        inputMode="decimal"
                        enterKeyHint="next"
                        value={row.quantityText}
                        disabled={disabled}
                        onChange={(e) =>
                          onRowChange(row.key, {
                            quantityText: e.target.value.replace(/[^\d.,\s]/g, "").slice(0, 16),
                          })
                        }
                        placeholder="0,788"
                        className={`${inputBase} ${quantityBad ? inputBad : inputOk}`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`receipt-unit-${row.key}`}
                        className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300 sm:hidden"
                      >
                        Đơn vị
                      </label>
                      <input
                        id={`receipt-unit-${row.key}`}
                        type="text"
                        value={row.unit}
                        maxLength={RECEIPT_LIMITS.maxUnitLength}
                        disabled={disabled}
                        onChange={(e) => onRowChange(row.key, { unit: e.target.value })}
                        placeholder="kg"
                        className={`${inputBase} ${unitBad ? inputBad : inputOk}`}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300 sm:hidden">
                        Đơn giá
                      </label>
                      <AmountInput
                        value={row.unitPriceText}
                        onChange={(value) => onRowChange(row.key, { unitPriceText: value })}
                        currency={currency}
                        placeholder="Tùy chọn"
                        disabled={disabled}
                        inputClassName={`${inputBase} ${unitPriceBad ? inputBad : inputOk}`}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-300 sm:hidden">
                        Thành tiền
                      </label>
                      <AmountInput
                        value={row.amountText}
                        onChange={(value) => onRowChange(row.key, { amountText: value })}
                        currency={currency}
                        placeholder="0,00"
                        required
                        disabled={disabled}
                        inputClassName={`${inputBase} ${amountBad ? inputBad : inputOk}`}
                      />
                    </div>

                    <div className="col-span-2 flex justify-end sm:col-span-1 sm:justify-center">
                      <button
                        type="button"
                        onClick={() => onRemoveRow(row.key)}
                        disabled={disabled || rows.length <= 1}
                        title={
                          rows.length <= 1
                            ? "Bill cần ít nhất một món"
                            : "Xóa dòng này khỏi bill"
                        }
                        aria-label={`Xóa dòng ${index + 1}`}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-sm font-semibold text-zinc-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400 sm:min-h-10 sm:w-10 sm:px-0"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span className="sm:hidden">Xóa dòng</span>
                      </button>
                    </div>
                  </div>

                  {inlineError && (
                    <p className="mt-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                      {inlineError}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <datalist id="receipt-product-suggestions">
          {suggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onAddRow}
            disabled={disabled || !canAdd}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-blue-900 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
          >
            <Plus className="h-4 w-4" />
            Thêm dòng
          </button>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Tối đa {RECEIPT_LIMITS.maxItems} món/bill
          </span>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/30">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-zinc-600 dark:text-zinc-300">Tổng các món</span>
          <span className="font-black text-zinc-900 dark:text-zinc-50">
            {formatMoney(totalMinor, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-zinc-600 dark:text-zinc-300">Số tiền giao dịch</span>
          <span className="font-bold text-zinc-900 dark:text-zinc-50">
            {formatMoney(txAmountMinor, currency)}
          </span>
        </div>
        <div className="border-t border-zinc-200 pt-2 dark:border-zinc-800">
          {matched ? (
            <div className="flex items-center justify-between gap-3 text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Chênh lệch
              </span>
              <span>Khớp ({signedMoney(diffMinor, currency)})</span>
            </div>
          ) : (
            <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
              <div className="flex items-start justify-between gap-3 text-sm font-bold">
                <span className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Chênh lệch
                </span>
                <span>{signedMoney(diffMinor, currency)}</span>
              </div>
              <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300/90">
                Tổng món lệch so với số tiền giao dịch. Bạn vẫn có thể lưu sau khi xác nhận; số tiền
                giao dịch sẽ không thay đổi.
              </p>
            </div>
          )}
        </div>
        {invalidCount > 0 && (
          <p className="text-xs font-semibold leading-relaxed text-amber-700 dark:text-amber-400">
            Có {invalidCount} dòng chưa hợp lệ; tổng tạm tính chỉ cộng các dòng đã hợp lệ.
          </p>
        )}
      </div>
    </div>
  );
};
