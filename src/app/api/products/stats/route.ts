import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, serverError, unauthorized } from "@/lib/api";
import { addDaysISO, compareISO, todayISO } from "@/lib/dates";
import { readDate } from "@/lib/validation";

type QuantityTotal = { unit: string | null; quantity: number };

type ProductAggregate = {
  productId: string | null;
  name: string;
  currency: string;
  totalMinor: number;
  purchaseReceiptIds: Set<string>;
  quantities: Map<string, QuantityTotal>;
  unitPriceSum: number;
  unitPriceCount: number;
  lastPurchasedAt: string | null;
  purchases: Array<{
    receiptId: string;
    date: string;
    storeName: string | null;
    quantity: number | null;
    unit: string | null;
    unitPriceMinor: number | null;
    amountMinor: number;
    currency: string;
    transactionId: string;
    transactionTitle: string;
  }>;
};

function addCurrencyTotal(map: Map<string, number>, currency: string, amountMinor: number) {
  map.set(currency, (map.get(currency) ?? 0) + amountMinor);
}

function toCurrencyTotals(map: Map<string, number>) {
  return Array.from(map.entries())
    .map(([currency, totalMinor]) => ({ currency, totalMinor }))
    .sort((a, b) => b.totalMinor - a.totalMinor);
}

export async function GET(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { searchParams } = new URL(req.url);
    const today = todayISO(auth.family.timezone);
    const from = readDate(searchParams.get("from")) ?? addDaysISO(today, -29);
    const to = readDate(searchParams.get("to")) ?? today;
    if (compareISO(from, to) > 0) return badRequest("Khoảng ngày không hợp lệ");

    const receipts = await prisma.receipt.findMany({
      where: {
        familyId: auth.family.id,
        transaction: { archivedAt: null },
      },
      include: {
        items: {
          orderBy: { sortOrder: "asc" },
          include: { product: { select: { id: true, name: true } } },
        },
        transaction: {
          select: {
            id: true,
            title: true,
            amountMinor: true,
            currency: true,
            actualDate: true,
            expectedDate: true,
          },
        },
      },
    });

    const aggregates = new Map<string, ProductAggregate>();
    const itemTotals = new Map<string, number>();
    const receiptTotals = new Map<string, number>();
    const transactionTotals = new Map<string, number>();

    for (const receipt of receipts) {
      const date =
        receipt.receiptDate ??
        receipt.transaction.actualDate ??
        receipt.transaction.expectedDate ??
        receipt.createdAt.toISOString().slice(0, 10);
      if (compareISO(date, from) < 0 || compareISO(date, to) > 0) continue;

      addCurrencyTotal(receiptTotals, receipt.currency, receipt.totalMinor);
      addCurrencyTotal(
        transactionTotals,
        receipt.transaction.currency,
        receipt.transaction.amountMinor
      );

      for (const item of receipt.items) {
        addCurrencyTotal(itemTotals, receipt.currency, item.amountMinor);
        const key = `${item.productId ?? `raw:${item.rawName.toLowerCase()}`}|${receipt.currency}`;
        let aggregate = aggregates.get(key);
        if (!aggregate) {
          aggregate = {
            productId: item.productId,
            name: item.product?.name ?? item.rawName,
            currency: receipt.currency,
            totalMinor: 0,
            purchaseReceiptIds: new Set(),
            quantities: new Map(),
            unitPriceSum: 0,
            unitPriceCount: 0,
            lastPurchasedAt: null,
            purchases: [],
          };
          aggregates.set(key, aggregate);
        }

        aggregate.totalMinor += item.amountMinor;
        aggregate.purchaseReceiptIds.add(receipt.id);
        if (item.quantity !== null && item.quantity !== undefined) {
          const unitKey = item.unit ?? "";
          const current = aggregate.quantities.get(unitKey);
          if (current) current.quantity += item.quantity;
          else aggregate.quantities.set(unitKey, { unit: item.unit ?? null, quantity: item.quantity });
        }
        if (item.unitPriceMinor !== null) {
          aggregate.unitPriceSum += item.unitPriceMinor;
          aggregate.unitPriceCount++;
        }
        if (!aggregate.lastPurchasedAt || compareISO(date, aggregate.lastPurchasedAt) > 0) {
          aggregate.lastPurchasedAt = date;
        }

        if (aggregate.purchases.length < 200) {
          aggregate.purchases.push({
            receiptId: receipt.id,
            date,
            storeName: receipt.storeName,
            quantity: item.quantity,
            unit: item.unit,
            unitPriceMinor: item.unitPriceMinor,
            amountMinor: item.amountMinor,
            currency: receipt.currency,
            transactionId: receipt.transaction.id,
            transactionTitle: receipt.transaction.title,
          });
        }
      }
    }

    const products = Array.from(aggregates.values())
      .map((aggregate) => ({
        productId: aggregate.productId,
        name: aggregate.name,
        currency: aggregate.currency,
        totalMinor: aggregate.totalMinor,
        purchaseCount: aggregate.purchaseReceiptIds.size,
        quantities: Array.from(aggregate.quantities.values()).sort((a, b) => b.quantity - a.quantity),
        averageUnitPriceMinor:
          aggregate.unitPriceCount > 0
            ? Math.round(aggregate.unitPriceSum / aggregate.unitPriceCount)
            : null,
        lastPurchasedAt: aggregate.lastPurchasedAt,
        purchases: aggregate.purchases.sort((a, b) => compareISO(b.date, a.date)),
      }))
      .sort((a, b) => b.totalMinor - a.totalMinor);

    return NextResponse.json({
      success: true,
      data: {
        from,
        to,
        products,
        totals: {
          items: toCurrencyTotals(itemTotals),
          receipts: toCurrencyTotals(receiptTotals),
          transactions: toCurrencyTotals(transactionTotals),
        },
      },
    });
  } catch (error) {
    return serverError("Lỗi tổng hợp món đã mua", error);
  }
}
