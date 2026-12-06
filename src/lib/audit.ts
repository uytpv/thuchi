// Nhật ký kiểm toán cho giao dịch: ghi lại ai sửa, khi nào, từ giá trị nào
// sang giá trị nào. Giao dịch không bị xoá cứng, chỉ lưu trữ, nên dấu vết
// vẫn còn sau khi sửa.

import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { minorToNumber } from "./money";
import { formatDDMMYYYY, isValidISODate } from "./dates";
import type { TxWithRelations } from "./dto";

export type TxSnapshot = {
  title: string;
  type: string;
  amount: number;
  currency: string;
  account: string | null;
  toAccount: string | null;
  category: string | null;
  payer: string | null;
  beneficiary: string | null;
  expectedDate: string | null;
  actualDate: string | null;
  status: string;
  notes: string | null;
};

export function transactionSnapshot(tx: TxWithRelations): TxSnapshot {
  return {
    title: tx.title,
    type: tx.type,
    amount: minorToNumber(tx.amountMinor, tx.currency),
    currency: tx.currency,
    account: tx.account?.name ?? null,
    toAccount: tx.toAccount?.name ?? null,
    category: tx.category?.name ?? null,
    payer: tx.payer?.name ?? tx.payer?.username ?? null,
    beneficiary: tx.beneficiary?.name ?? tx.beneficiary?.username ?? null,
    expectedDate: tx.expectedDate,
    actualDate: tx.actualDate,
    status: tx.status,
    notes: tx.notes,
  };
}

const TYPE_LABEL: Record<string, string> = {
  INCOME: "Thu",
  EXPENSE: "Chi",
  TRANSFER: "Chuyển tiền",
};

const STATUS_LABEL: Record<string, string> = {
  COMPLETED: "Đã thực hiện",
  PLANNED: "Dự kiến",
  CANCELLED: "Đã huỷ",
};

const FIELD_LABEL: Record<keyof TxSnapshot, string> = {
  title: "Nội dung",
  type: "Loại",
  amount: "Số tiền",
  currency: "Tiền tệ",
  account: "Ví",
  toAccount: "Ví đích",
  category: "Danh mục",
  payer: "Người trả/nhận",
  beneficiary: "Người nhận/cho",
  expectedDate: "Ngày dự kiến",
  actualDate: "Ngày thực hiện",
  status: "Trạng thái",
  notes: "Ghi chú",
};

function formatValue(key: keyof TxSnapshot, value: unknown, currency: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "amount") {
    return new Intl.NumberFormat("fi-FI", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "VND" ? 0 : 2,
    }).format(Number(value));
  }
  if (key === "type") return TYPE_LABEL[String(value)] ?? String(value);
  if (key === "status") return STATUS_LABEL[String(value)] ?? String(value);
  if (key === "expectedDate" || key === "actualDate") {
    const iso = String(value).slice(0, 10);
    return isValidISODate(iso) ? formatDDMMYYYY(iso) : String(value);
  }
  return String(value);
}

/** Mô tả ngắn các thay đổi giữa hai ảnh chụp giao dịch. */
export function describeChanges(before: TxSnapshot, after: TxSnapshot): string[] {
  const changes: string[] = [];
  const keys = Object.keys(after) as (keyof TxSnapshot)[];
  for (const key of keys) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    changes.push(
      `${FIELD_LABEL[key]}: ${formatValue(key, before[key], after.currency)} → ${formatValue(
        key,
        after[key],
        after.currency
      )}`
    );
  }
  return changes;
}

export async function writeTransactionAudit(input: {
  familyId: string;
  transactionId: string;
  action: "CREATE" | "UPDATE" | "ARCHIVE";
  actorId?: string | null;
  before?: TxSnapshot | null;
  after?: TxSnapshot | null;
}): Promise<void> {
  const { familyId, transactionId, action, actorId, before, after } = input;

  let note: string;
  if (action === "CREATE") {
    note = "Tạo giao dịch";
  } else if (action === "ARCHIVE") {
    note = "Lưu trữ giao dịch (không xoá cứng)";
  } else {
    if (!before || !after) return;
    const changes = describeChanges(before, after);
    if (changes.length === 0) return;
    note = changes.join("; ");
  }

  await prisma.transactionAudit.create({
    data: {
      familyId,
      transactionId,
      action,
      actorId: actorId ?? null,
      before: before ? (before as unknown as Prisma.InputJsonValue) : undefined,
      after: after ? (after as unknown as Prisma.InputJsonValue) : undefined,
      note,
    },
  });
}
