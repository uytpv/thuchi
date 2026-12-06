// Số dư ví luôn được SUY RA từ giao dịch, không lưu cột số dư ghi tay.

import type { Account, Transaction } from "@prisma/client";
import { prisma } from "./prisma";
import { toEurMinor } from "./money";

export type AccountBalance = {
  account: Account;
  /** Số dư hiện tại, đơn vị gốc của ví (minor unit). */
  balanceMinor: number;
  /** Số dư quy ra EUR minor unit. */
  balanceEurMinor: number;
  /** Tiền đã để dành (không tiêu được), đơn vị gốc. */
  reservedMinor: number;
  /** Số tiền có thể dùng = balance - reserved (đơn vị gốc). */
  availableMinor: number;
};

type TxSlice = Pick<
  Transaction,
  "type" | "amountMinor" | "currency" | "accountId" | "toAccountId" | "toAmountMinor" | "fxToEur"
>;

function convertToAccountCurrency(amountMinor: number, fromCurrency: string, accountCurrency: string, eurVndRate: number): number {
  if (fromCurrency === accountCurrency) return amountMinor;
  const eur = toEurMinor(amountMinor, fromCurrency, eurVndRate);
  if (accountCurrency === "VND") return Math.round((eur / 100) * eurVndRate);
  return eur;
}

/** Cộng dồn ảnh hưởng của một giao dịch đã hoàn thành lên số dư các ví. */
export function applyTransactionToBalances(
  deltas: Map<string, number>,
  tx: TxSlice,
  accountCurrencies: Map<string, string>,
  eurVndRate: number
) {
  if (tx.type === "TRANSFER") {
    if (tx.accountId) {
      const cur = accountCurrencies.get(tx.accountId) ?? tx.currency;
      const out = convertToAccountCurrency(tx.amountMinor, tx.currency, cur, eurVndRate);
      deltas.set(tx.accountId, (deltas.get(tx.accountId) ?? 0) - out);
    }
    if (tx.toAccountId) {
      const cur = accountCurrencies.get(tx.toAccountId) ?? tx.currency;
      const targetMinor =
        tx.toAmountMinor ??
        convertToAccountCurrency(tx.amountMinor, tx.currency, cur, eurVndRate);
      deltas.set(tx.toAccountId, (deltas.get(tx.toAccountId) ?? 0) + targetMinor);
    }
    return;
  }

  if (!tx.accountId) return;
  const cur = accountCurrencies.get(tx.accountId) ?? tx.currency;
  const amount = convertToAccountCurrency(tx.amountMinor, tx.currency, cur, eurVndRate);
  const sign = tx.type === "INCOME" ? 1 : -1;
  deltas.set(tx.accountId, (deltas.get(tx.accountId) ?? 0) + sign * amount);
}

/** Tải số dư của toàn bộ ví trong một gia đình. */
export async function getBalances(familyId: string, eurVndRate: number): Promise<Map<string, AccountBalance>> {
  const accounts = await prisma.account.findMany({
    where: { familyId, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  const currencies = new Map(accounts.map((a) => [a.id, a.currency]));
  const deltas = new Map<string, number>();

  const completed = await prisma.transaction.findMany({
    where: {
      familyId,
      status: "COMPLETED",
      archivedAt: null,
      OR: [{ accountId: { not: null } }, { toAccountId: { not: null } }],
    },
    select: {
      type: true,
      amountMinor: true,
      currency: true,
      accountId: true,
      toAccountId: true,
      toAmountMinor: true,
      fxToEur: true,
    },
  });

  for (const tx of completed) {
    applyTransactionToBalances(deltas, tx, currencies, eurVndRate);
  }

  const result = new Map<string, AccountBalance>();
  for (const account of accounts) {
    const balanceMinor = account.initialBalanceMinor + (deltas.get(account.id) ?? 0);
    const reservedMinor = Math.min(account.reservedAmountMinor, Math.max(balanceMinor, 0));
    result.set(account.id, {
      account,
      balanceMinor,
      balanceEurMinor: toEurMinor(balanceMinor, account.currency, eurVndRate),
      reservedMinor: account.reservedAmountMinor,
      availableMinor: balanceMinor - reservedMinor,
    });
  }

  return result;
}

/** Số dư hiện tại của một ví (dùng khi cần kiểm tra nhanh). */
export async function getAccountBalance(familyId: string, accountId: string, eurVndRate: number): Promise<number | null> {
  const balances = await getBalances(familyId, eurVndRate);
  return balances.get(accountId)?.balanceMinor ?? null;
}
