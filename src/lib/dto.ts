// Chuyển dữ liệu Prisma sang dạng "DTO" mà giao diện đang dùng.
// Giữ tên trường cũ (payer, beneficiary, currentBalance, recurringRule...) để
// các component hiện tại không phải viết lại toàn bộ.

import type { Prisma } from "@prisma/client";
import { minorToNumber } from "./money";

export const txInclude = {
  account: true,
  toAccount: true,
  category: true,
  payer: { select: { id: true, username: true, name: true, avatar: true } },
  beneficiary: { select: { id: true, username: true, name: true, avatar: true } },
  scheduledItem: { select: { id: true, title: true, type: true } },
  importBatch: { select: { id: true, fileName: true } },
  receipt: {
    select: {
      id: true,
      totalMinor: true,
      currency: true,
      _count: { select: { items: true } },
    },
  },
} satisfies Prisma.TransactionInclude;

export type TxWithRelations = Prisma.TransactionGetPayload<{ include: typeof txInclude }>;

export const scheduledInclude = {
  account: true,
  toAccount: true,
  category: true,
  payer: { select: { id: true, username: true, name: true, avatar: true } },
  beneficiary: { select: { id: true, username: true, name: true, avatar: true } },
  overrides: true,
} satisfies Prisma.ScheduledItemInclude;

export type ScheduledWithRelations = Prisma.ScheduledItemGetPayload<{ include: typeof scheduledInclude }>;

export type AccountDTO = {
  id: string;
  name: string;
  owner: string;
  ownerName: string;
  ownerArchived: boolean;
  ownerId: string | null;
  currency: string;
  initialBalance: number;
  currentBalance: number;
  currentBalanceMinor: number;
  reservedAmount: number;
  warningThreshold: number | null;
  icon: string | null;
  accountNumber: string | null;
  color: string | null;
  sortOrder: number;
};

type AccountLike = {
  id: string;
  name: string;
  ownerId: string | null;
  owner?: { username: string; name?: string; archivedAt?: Date | null } | null;
  currency: string;
  initialBalanceMinor: number;
  reservedAmountMinor: number;
  warningThresholdMinor: number | null;
  icon: string | null;
  accountNumber: string | null;
  color: string | null;
  sortOrder: number;
};

export function accountToDTO(account: AccountLike, balanceMinor?: number): AccountDTO {
  const currentMinor = balanceMinor ?? account.initialBalanceMinor;
  return {
    id: account.id,
    name: account.name,
    owner: account.owner?.username ?? "",
    ownerName: account.owner?.name ?? "",
    ownerArchived: Boolean(account.owner?.archivedAt),
    ownerId: account.ownerId,
    currency: account.currency,
    initialBalance: minorToNumber(account.initialBalanceMinor, account.currency),
    currentBalance: minorToNumber(currentMinor, account.currency),
    currentBalanceMinor: currentMinor,
    reservedAmount: minorToNumber(account.reservedAmountMinor, account.currency),
    warningThreshold:
      account.warningThresholdMinor === null ? null : minorToNumber(account.warningThresholdMinor, account.currency),
    icon: account.icon,
    accountNumber: account.accountNumber,
    color: account.color,
    sortOrder: account.sortOrder,
  };
}

export function transactionToDTO(tx: TxWithRelations, balanceByAccount?: Map<string, number>) {
  const account = tx.account
    ? accountToDTO({ ...tx.account, owner: null }, balanceByAccount?.get(tx.account.id))
    : null;
  const toAccount = tx.toAccount ? accountToDTO({ ...tx.toAccount, owner: null }) : null;

  return {
    id: tx.id,
    title: tx.title,
    type: tx.type,
    amount: minorToNumber(tx.amountMinor, tx.currency),
    amountMinor: tx.amountMinor,
    currency: tx.currency,
    amountInEur: tx.amountEurMinor / 100,
    amountEurMinor: tx.amountEurMinor,
    toAmount:
      tx.toAmountMinor === null || tx.toAmountMinor === undefined
        ? null
        : minorToNumber(tx.toAmountMinor, tx.toAccount?.currency ?? tx.currency),
    payer: tx.payer?.username ?? "",
    beneficiary: tx.beneficiary?.username ?? "",
    payerName: tx.payer?.name ?? "",
    beneficiaryName: tx.beneficiary?.name ?? "",
    expectedDate: tx.expectedDate,
    actualDate: tx.actualDate,
    status: tx.status,
    notes: tx.notes,
    iban: tx.iban,
    viite: tx.viite,
    virtualBarcode: tx.virtualBarcode,
    payeeName: tx.payeeName,
    accountId: tx.accountId,
    toAccountId: tx.toAccountId,
    categoryId: tx.categoryId,
    account,
    toAccount,
    category: tx.category
      ? {
          id: tx.category.id,
          name: tx.category.name,
          type: tx.category.type,
          icon: tx.category.icon,
          color: tx.category.color,
        }
      : null,
    recurringRuleId: tx.scheduledItemId,
    scheduledItemId: tx.scheduledItemId,
    scheduledItem: tx.scheduledItem,
    occurrenceDate: tx.occurrenceDate,
    importBatchId: tx.importBatchId,
    externalKey: tx.externalKey,
    receipt: tx.receipt
      ? {
          id: tx.receipt.id,
          itemCount: tx.receipt._count.items,
          totalMinor: tx.receipt.totalMinor,
          total: minorToNumber(tx.receipt.totalMinor, tx.receipt.currency),
          currency: tx.receipt.currency,
        }
      : null,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  };
}

function recurrenceToFrequency(recurrence: string): string {
  switch (recurrence) {
    case "NONE":
      return "ONE_TIME";
    case "MULTI_DAY_MONTHLY":
      return "TWICE_MONTHLY";
    case "QUARTERLY":
      return "QUARTERLY";
    case "YEARLY":
      return "YEARLY";
    case "BIWEEKLY":
      return "BIWEEKLY";
    default:
      return recurrence;
  }
}

export function scheduledToDTO(item: ScheduledWithRelations, balanceByAccount?: Map<string, number>) {
  return {
    id: item.id,
    title: item.title,
    type: item.type,
    amount: minorToNumber(item.amountMinor, item.currency),
    amountMinor: item.amountMinor,
    amountMode: item.amountMode,
    currency: item.currency,
    payer: item.payer?.username ?? "",
    beneficiary: item.beneficiary?.username ?? "",
    payerName: item.payer?.name ?? "",
    beneficiaryName: item.beneficiary?.name ?? "",
    frequency: recurrenceToFrequency(item.recurrence),
    recurrence: item.recurrence,
    dueDay: item.daysOfMonth[0] ?? null,
    secondDueDay: item.daysOfMonth[1] ?? null,
    daysOfMonth: item.daysOfMonth,
    dayOfWeek: item.dayOfWeek,
    monthOfYear: item.monthOfYear,
    startDate: item.startDate,
    endDate: item.endDate,
    endType: item.endType,
    endCount: item.endCount,
    skipDates: item.skipDates,
    shiftToBusinessDay: item.shiftToBusinessDay,
    notes: item.notes,
    iban: item.iban,
    viite: item.viite,
    virtualBarcode: item.virtualBarcode,
    payeeName: item.payeeName,
    active: item.active,
    accountId: item.accountId,
    toAccountId: item.toAccountId,
    categoryId: item.categoryId,
    account: item.account
      ? accountToDTO({ ...item.account, owner: null }, balanceByAccount?.get(item.account.id))
      : null,
    toAccount: item.toAccount ? accountToDTO({ ...item.toAccount, owner: null }) : null,
    category: item.category
      ? {
          id: item.category.id,
          name: item.category.name,
          type: item.category.type,
          icon: item.category.icon,
          color: item.category.color,
        }
      : null,
    overrides: item.overrides.map((o) => ({
      occurrenceDate: o.occurrenceDate,
      amountMinor: o.amountMinor,
      skipped: o.skipped,
      note: o.note,
    })),
    createdAt: item.createdAt,
  };
}

export function memberToDTO(member: {
  id: string;
  username: string;
  name: string;
  role: string;
  avatar: string | null;
  color: string | null;
}) {
  return {
    id: member.id,
    username: member.username,
    name: member.name,
    role: member.role,
    avatar: member.avatar,
    color: member.color,
  };
}
