"use client";

import React from "react";
import { formatMoney, isAmountExpression, parseAmountToMinor } from "@/lib/money";

interface AmountInputProps {
  value: string;
  onChange: (value: string) => void;
  currency?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  showPreview?: boolean;
}

/**
 * Ô nhập số tiền hỗ trợ phép tính (+, -, *, x, /) và hiển thị kết quả tạm tính ngay bên dưới.
 */
export const AmountInput: React.FC<AmountInputProps> = ({
  value,
  onChange,
  currency = "EUR",
  placeholder,
  required,
  className = "",
  inputClassName = "w-full px-4 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none",
  autoFocus,
  disabled,
  showPreview = true,
}) => {
  const hasExpr = showPreview && isAmountExpression(value);
  const minor = hasExpr ? parseAmountToMinor(value, currency) : null;

  const appendOperator = (op: string) => {
    onChange(`${value}${op}`);
  };

  return (
    <div className={className}>
      <input
        type="text"
        inputMode="decimal"
        required={required}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        onChange={(e) =>
          onChange(e.target.value.replace(/[^\d.,+\-*/()×xX÷\s]/g, ""))
        }
        placeholder={placeholder}
        className={inputClassName}
      />
      <div className="mt-1.5 flex items-center gap-1.5 sm:hidden">
        {[
          { label: "+", op: "+" },
          { label: "−", op: "-" },
          { label: "×", op: "x" },
          { label: "÷", op: "/" },
        ].map((item) => (
          <button
            key={item.op}
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => appendOperator(item.op)}
            className="flex h-8 flex-1 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-sm font-bold text-zinc-700 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            {item.label}
          </button>
        ))}
      </div>
      {hasExpr &&
        (minor !== null ? (
          <p
            aria-live="polite"
            className="mt-1 text-xs font-semibold text-blue-600 dark:text-blue-400"
          >
            = {formatMoney(minor, currency)}
          </p>
        ) : (
          <p aria-live="polite" className="mt-1 text-xs font-semibold text-red-500">
            Phép tính chưa hợp lệ
          </p>
        ))}
    </div>
  );
};
