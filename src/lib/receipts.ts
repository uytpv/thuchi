// Dữ liệu chi tiết hóa đơn dùng chung cho API và xuất JSON.
// Chỉ chạy phía máy chủ (dùng crypto để chống nhập trùng).

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { minorToNumber } from "./money";
import { normalizeProductName } from "./receipt-parser";

export const receiptInclude = {
  items: {
    orderBy: { sortOrder: "asc" },
    include: { product: { select: { id: true, name: true } } },
  },
} satisfies Prisma.ReceiptInclude;

export type ReceiptWithItems = Prisma.ReceiptGetPayload<{ include: typeof receiptInclude }>;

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
  createdAt: Date;
  updatedAt: Date;
  items: ReceiptItemDTO[];
};

export function receiptToDTO(receipt: ReceiptWithItems): ReceiptDTO {
  return {
    id: receipt.id,
    transactionId: receipt.transactionId,
    storeName: receipt.storeName,
    receiptDate: receipt.receiptDate,
    totalMinor: receipt.totalMinor,
    total: minorToNumber(receipt.totalMinor, receipt.currency),
    currency: receipt.currency,
    sourceType: receipt.sourceType,
    createdAt: receipt.createdAt,
    updatedAt: receipt.updatedAt,
    items: receipt.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product?.name ?? null,
      rawName: item.rawName,
      quantity: item.quantity,
      unit: item.unit,
      unitPriceMinor: item.unitPriceMinor,
      amountMinor: item.amountMinor,
      sortOrder: item.sortOrder,
    })),
  };
}

/** Hash nội dung bill để phát hiện nhập trùng trong cùng nhà. */
export function computeReceiptHash(input: {
  receiptDate: string | null;
  currency: string;
  totalMinor: number;
  items: Array<{
    rawName: string;
    quantity: number | null;
    unit: string | null;
    amountMinor: number;
  }>;
}): string {
  const canonicalItems = input.items
    .map(
      (item) =>
        `${normalizeProductName(item.rawName)}|${item.amountMinor}|${item.quantity ?? ""}|${
          item.unit ?? ""
        }`
    )
    .sort()
    .join(";");
  const payload = `${input.receiptDate ?? ""}|${input.currency}|${input.totalMinor}|${canonicalItems}`;
  return createHash("sha256").update(payload).digest("hex");
}
