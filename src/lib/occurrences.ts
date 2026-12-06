// Trạng thái từng kỳ của một khoản định kỳ: đã trả, trả một phần, còn nợ.
// Số tiền đã trả được suy ra từ các giao dịch COMPLETED gắn với kỳ đó.

import { prisma } from "./prisma";
import { generateOccurrences } from "./schedule";
import { convertMinor } from "./money";
import { compareISO, todayISO } from "./dates";

export type OccurrenceItem = Parameters<typeof generateOccurrences>[0] & {
  id: string;
  currency: string;
  amountMinor: number;
  overrides?: { occurrenceDate: string; amountMinor: number | null; skipped: boolean; deferredDate?: string | null }[];
};

export type OccurrenceState = {
  occurrenceDate: string;
  dueDate: string;
  amountMinor: number;
  paidMinor: number;
  remainingMinor: number;
  deferredDate: string | null;
  skipped: boolean;
  status: "PAID" | "PARTIAL" | "UNPAID" | "SKIPPED" | "OVERDUE";
};

async function paidByOccurrence(
  familyId: string,
  scheduledItemId: string,
  currency: string,
  eurVndRate: number,
  from: string,
  to: string
): Promise<Map<string, number>> {
  const payments = await prisma.transaction.findMany({
    where: {
      familyId,
      scheduledItemId,
      status: "COMPLETED",
      archivedAt: null,
      occurrenceDate: { not: null, gte: from, lte: to },
    },
    select: { occurrenceDate: true, amountMinor: true, currency: true },
  });

  const result = new Map<string, number>();
  for (const tx of payments) {
    if (!tx.occurrenceDate) continue;
    const date = tx.occurrenceDate.slice(0, 10);
    const paid = convertMinor(tx.amountMinor, tx.currency, currency, eurVndRate);
    result.set(date, (result.get(date) ?? 0) + paid);
  }
  return result;
}

export async function getOccurrenceStates(input: {
  familyId: string;
  item: OccurrenceItem;
  from: string;
  to: string;
  eurVndRate: number;
  today?: string;
  timezone?: string;
}): Promise<OccurrenceState[]> {
  const { familyId, item, from, to, eurVndRate } = input;
  const today = input.today ?? todayISO(input.timezone);

  const paid = await paidByOccurrence(familyId, item.id, item.currency, eurVndRate, from, to);
  const overrides = new Map((item.overrides ?? []).map((o) => [o.occurrenceDate, o]));
  const occurrences = generateOccurrences(item, from, to);

  return occurrences
    .map((occ): OccurrenceState => {
      const override = overrides.get(occ.baseDate);
      const amountMinor = override?.amountMinor ?? item.amountMinor;
      const paidMinor = paid.get(occ.baseDate) ?? 0;
      const remainingMinor = Math.max(0, amountMinor - paidMinor);
      const skipped = Boolean(override?.skipped);
      const deferredDate = override?.deferredDate ?? null;
      const dueDate =
        deferredDate && compareISO(deferredDate, occ.date) >= 0 ? deferredDate : occ.date;

      let status: OccurrenceState["status"];
      if (skipped) status = "SKIPPED";
      else if (remainingMinor <= 0) status = "PAID";
      else if (compareISO(dueDate, today) < 0) status = "OVERDUE";
      else if (paidMinor > 0) status = "PARTIAL";
      else status = "UNPAID";

      return {
        occurrenceDate: occ.baseDate,
        dueDate,
        amountMinor,
        paidMinor,
        remainingMinor,
        deferredDate,
        skipped,
        status,
      };
    })
    .sort((a, b) => compareISO(a.occurrenceDate, b.occurrenceDate));
}

/** Lấy đúng một kỳ để ghi nhận thanh toán (dùng trong API giao dịch). */
export async function getOccurrenceForPayment(input: {
  familyId: string;
  item: OccurrenceItem;
  occurrenceDate: string;
  eurVndRate: number;
  today?: string;
  timezone?: string;
}): Promise<OccurrenceState | null> {
  const states = await getOccurrenceStates({
    ...input,
    from: input.occurrenceDate,
    to: input.occurrenceDate,
  });
  return states.find((s) => s.occurrenceDate === input.occurrenceDate) ?? null;
}
