// Kiểu dữ liệu và kiểm tra bản nháp chi tiết bill phía trình duyệt.
// Mọi số tiền vẫn quy về minor unit trước khi gửi máy chủ.

import { formatMoney, minorDigits, minorToNumber, parseAmountToMinor } from "./money";
import { parseQuantity, RECEIPT_LIMITS } from "./receipt-parser";

export type DraftRow = {
  key: string;
  rawName: string;
  quantityText: string;
  unit: string;
  unitPriceText: string;
  amountText: string;
};

export type ParsedDraftItem = {
  rawName: string;
  quantity: number | null;
  unit: string | null;
  unitPriceMinor: number | null;
  amountMinor: number;
};

export type RowInspection = {
  parsed: ParsedDraftItem | null;
  errors: string[];
  liveError: string | null;
  amountMinor: number | null;
  invalid: {
    name: boolean;
    quantity: boolean;
    unit: boolean;
    unitPrice: boolean;
    amount: boolean;
  };
  missing: { name: boolean; amount: boolean };
};

export type DraftSourceItem = {
  rawName: string;
  quantity: number | null;
  unit: string | null;
  unitPriceMinor: number | null;
  amountMinor: number;
};

let rowSerial = 0;

export function makeRow(initial?: Partial<Omit<DraftRow, "key">>): DraftRow {
  rowSerial += 1;
  return {
    key: `receipt-row-${rowSerial}`,
    rawName: initial?.rawName ?? "",
    quantityText: initial?.quantityText ?? "",
    unit: initial?.unit ?? "",
    unitPriceText: initial?.unitPriceText ?? "",
    amountText: initial?.amountText ?? "",
  };
}

export function formatMinorForInput(minor: number, currency: string): string {
  const value = minorToNumber(minor, currency);
  return value.toFixed(minorDigits(currency)).replace(".", ",");
}

export function formatQuantityForInput(quantity: number | null): string {
  if (quantity === null || quantity === undefined) return "";
  return String(quantity).replace(".", ",");
}

export function itemToRow(item: DraftSourceItem, currency: string): DraftRow {
  return makeRow({
    rawName: item.rawName,
    quantityText: formatQuantityForInput(item.quantity),
    unit: item.unit ?? "",
    unitPriceText:
      item.unitPriceMinor === null || item.unitPriceMinor === undefined
        ? ""
        : formatMinorForInput(item.unitPriceMinor, currency),
    amountText: formatMinorForInput(item.amountMinor, currency),
  });
}

export function inspectRow(row: DraftRow, index: number, currency: string): RowInspection {
  const label = `Dòng ${index + 1}`;
  const errors: string[] = [];
  let liveError: string | null = null;
  const invalid = {
    name: false,
    quantity: false,
    unit: false,
    unitPrice: false,
    amount: false,
  };
  const missing = { name: false, amount: false };

  const rawName = row.rawName.trim();
  if (!rawName) {
    errors.push(`${label}: thiếu tên món`);
    missing.name = true;
  } else if (rawName.length > RECEIPT_LIMITS.maxNameLength) {
    const msg = `${label}: tên món quá dài (tối đa ${RECEIPT_LIMITS.maxNameLength} ký tự)`;
    errors.push(msg);
    liveError ??= msg;
    invalid.name = true;
  }

  let quantity: number | null = null;
  const quantityText = row.quantityText.trim();
  if (quantityText) {
    const parsedQuantity = parseQuantity(quantityText);
    if (
      parsedQuantity === null ||
      !Number.isFinite(parsedQuantity) ||
      parsedQuantity < 0 ||
      parsedQuantity > RECEIPT_LIMITS.maxQuantity
    ) {
      const msg = `${label}: số lượng không hợp lệ (từ 0 đến ${RECEIPT_LIMITS.maxQuantity})`;
      errors.push(msg);
      liveError ??= msg;
      invalid.quantity = true;
    } else {
      quantity = Math.round(parsedQuantity * 1000) / 1000;
    }
  }

  const unit = row.unit.trim();
  if (unit.length > RECEIPT_LIMITS.maxUnitLength) {
    const msg = `${label}: đơn vị quá dài (tối đa ${RECEIPT_LIMITS.maxUnitLength} ký tự)`;
    errors.push(msg);
    liveError ??= msg;
    invalid.unit = true;
  }

  let unitPriceMinor: number | null = null;
  const priceText = row.unitPriceText.trim();
  if (priceText) {
    const parsedPrice = parseAmountToMinor(priceText, currency);
    if (parsedPrice === null || Math.abs(parsedPrice) > RECEIPT_LIMITS.maxItemAmountMinor) {
      const msg = `${label}: đơn giá không hợp lệ (tối đa ${formatMoney(
        RECEIPT_LIMITS.maxItemAmountMinor,
        currency
      )})`;
      errors.push(msg);
      liveError ??= msg;
      invalid.unitPrice = true;
    } else {
      unitPriceMinor = parsedPrice;
    }
  }

  let amountMinor: number | null = null;
  const amountText = row.amountText.trim();
  if (!amountText) {
    errors.push(`${label}: thiếu thành tiền`);
    missing.amount = true;
  } else {
    const parsedAmount = parseAmountToMinor(amountText, currency);
    if (parsedAmount === null || Math.abs(parsedAmount) > RECEIPT_LIMITS.maxItemAmountMinor) {
      const msg = `${label}: thành tiền không hợp lệ (tối đa ${formatMoney(
        RECEIPT_LIMITS.maxItemAmountMinor,
        currency
      )})`;
      errors.push(msg);
      liveError ??= msg;
      invalid.amount = true;
    } else {
      amountMinor = parsedAmount;
    }
  }

  const parsed: ParsedDraftItem | null =
    errors.length === 0 && amountMinor !== null
      ? {
          rawName,
          quantity,
          unit: unit || null,
          unitPriceMinor,
          amountMinor,
        }
      : null;

  return { parsed, errors, liveError, amountMinor, invalid, missing };
}
