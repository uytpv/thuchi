import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { readDate } from "@/lib/validation";
import { normalizeProductName, RECEIPT_LIMITS } from "@/lib/receipt-parser";
import {
  computeReceiptHash,
  receiptInclude,
  receiptToDTO,
  type ReceiptWithItems,
} from "@/lib/receipts";

const SOURCE_TYPES = new Set(["IMAGE", "PDF", "CSV", "MANUAL"]);

type ReceiptInputItem = {
  rawName: string;
  quantity: number | null;
  unit: string | null;
  unitPriceMinor: number | null;
  amountMinor: number;
};

async function loadExpenseTransaction(familyId: string, id: string) {
  return prisma.transaction.findFirst({
    where: { id, familyId, archivedAt: null },
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      currency: true,
      amountMinor: true,
      actualDate: true,
      expectedDate: true,
    },
  });
}

function readItem(value: unknown, index: number): ReceiptInputItem | string {
  if (!value || typeof value !== "object") return `Món ${index + 1}: dữ liệu không hợp lệ`;
  const raw = value as Record<string, unknown>;

  const rawName = String(raw.rawName ?? "").trim();
  if (!rawName) return `Món ${index + 1}: thiếu tên món`;
  if (rawName.length > RECEIPT_LIMITS.maxNameLength) {
    return `Món ${index + 1}: tên món quá dài (tối đa ${RECEIPT_LIMITS.maxNameLength} ký tự)`;
  }

  let quantity: number | null = null;
  if (raw.quantity !== undefined && raw.quantity !== null && raw.quantity !== "") {
    const parsed = Number(raw.quantity);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > RECEIPT_LIMITS.maxQuantity) {
      return `Món ${index + 1}: số lượng không hợp lệ`;
    }
    quantity = Math.round(parsed * 1000) / 1000;
  }

  const unit = raw.unit === undefined || raw.unit === null ? null : String(raw.unit).trim();
  if (unit && unit.length > RECEIPT_LIMITS.maxUnitLength) {
    return `Món ${index + 1}: đơn vị quá dài`;
  }

  let unitPriceMinor: number | null = null;
  if (raw.unitPriceMinor !== undefined && raw.unitPriceMinor !== null && raw.unitPriceMinor !== "") {
    const parsed = Number(raw.unitPriceMinor);
    if (!Number.isInteger(parsed) || Math.abs(parsed) > RECEIPT_LIMITS.maxItemAmountMinor) {
      return `Món ${index + 1}: đơn giá không hợp lệ`;
    }
    unitPriceMinor = parsed;
  }

  const amountMinor = Number(raw.amountMinor);
  if (!Number.isInteger(amountMinor) || Math.abs(amountMinor) > RECEIPT_LIMITS.maxItemAmountMinor) {
    return `Món ${index + 1}: thành tiền không hợp lệ`;
  }

  return {
    rawName,
    quantity,
    unit: unit || null,
    unitPriceMinor,
    amountMinor,
  };
}

async function ensureProducts(
  tx: Prisma.TransactionClient,
  familyId: string,
  items: ReceiptInputItem[]
): Promise<Map<string, string>> {
  const unique = new Map<string, { name: string; rawNames: Set<string> }>();
  for (const item of items) {
    const normalized = normalizeProductName(item.rawName);
    const current = unique.get(normalized);
    if (current) current.rawNames.add(item.rawName);
    else unique.set(normalized, { name: item.rawName, rawNames: new Set([item.rawName]) });
  }

  const existing = await tx.product.findMany({
    where: { familyId, normalizedName: { in: Array.from(unique.keys()) } },
  });
  const byNormalized = new Map(existing.map((product) => [product.normalizedName, product]));

  for (const [normalized, info] of unique) {
    const found = byNormalized.get(normalized);
    if (found) {
      const newAliases = Array.from(info.rawNames).filter((name) => !found.aliases.includes(name));
      if (newAliases.length > 0) {
        const updated = await tx.product.update({
          where: { id: found.id },
          data: { aliases: { push: newAliases } },
        });
        byNormalized.set(normalized, updated);
      }
    } else {
      const created = await tx.product.create({
        data: {
          familyId,
          name: info.name,
          normalizedName: normalized,
          aliases: Array.from(info.rawNames),
        },
      });
      byNormalized.set(normalized, created);
    }
  }

  return new Map(
    Array.from(byNormalized.entries()).map(([normalized, product]) => [normalized, product.id])
  );
}

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const transaction = await loadExpenseTransaction(auth.family.id, id);
    if (!transaction) return notFound("Không tìm thấy giao dịch");
    if (transaction.type !== "EXPENSE") {
      return badRequest("Chỉ giao dịch chi mới có chi tiết bill");
    }

    const receipt = await prisma.receipt.findFirst({
      where: { familyId: auth.family.id, transactionId: id },
      include: receiptInclude,
    });

    return NextResponse.json({
      success: true,
      data: receipt ? receiptToDTO(receipt) : null,
    });
  } catch (error) {
    return serverError("Lỗi tải chi tiết bill", error);
  }
}

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const transaction = await loadExpenseTransaction(auth.family.id, id);
    if (!transaction) return notFound("Không tìm thấy giao dịch");
    if (transaction.type !== "EXPENSE") {
      return badRequest("Chỉ giao dịch chi mới có chi tiết bill");
    }
    if (transaction.status !== "COMPLETED") {
      return badRequest("Chỉ gắn chi tiết bill cho giao dịch chi đã hoàn thành");
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return badRequest("Dữ liệu bill không hợp lệ");
    const payload = body as Record<string, unknown>;

    if (payload.currency !== undefined && payload.currency !== transaction.currency) {
      return badRequest("Tiền tệ của bill phải trùng với giao dịch");
    }

    const rawItems = payload.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return badRequest("Bill cần có ít nhất một món");
    }
    if (rawItems.length > RECEIPT_LIMITS.maxItems) {
      return badRequest(`Bill có quá nhiều món (tối đa ${RECEIPT_LIMITS.maxItems})`);
    }

    const items: ReceiptInputItem[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const parsed = readItem(rawItems[i], i);
      if (typeof parsed === "string") return badRequest(parsed);
      items.push(parsed);
    }

    const totalMinor = items.reduce((sum, item) => sum + item.amountMinor, 0);
    if (totalMinor <= 0) return badRequest("Tổng các món phải lớn hơn 0");

    const storeName =
      payload.storeName === undefined || payload.storeName === null
        ? null
        : String(payload.storeName).trim().slice(0, 120) || null;

    const receiptDate = readDate(payload.receiptDate);
    if (payload.receiptDate && !receiptDate) return badRequest("Ngày trên bill không hợp lệ");

    const sourceType =
      typeof payload.sourceType === "string" && SOURCE_TYPES.has(payload.sourceType)
        ? payload.sourceType
        : "MANUAL";

    const currency = transaction.currency;
    const contentHash = computeReceiptHash({
      receiptDate,
      currency,
      totalMinor,
      items,
    });

    const duplicate = await prisma.receipt.findFirst({
      where: {
        familyId: auth.family.id,
        contentHash,
        transactionId: { not: id },
      },
      include: {
        transaction: { select: { id: true, title: true, actualDate: true, expectedDate: true } },
      },
    });

    if (duplicate && payload.confirmDuplicate !== true) {
      return NextResponse.json(
        {
          success: false,
          code: "DUPLICATE_RECEIPT",
          error: "Bill này có vẻ đã được nhập cho một giao dịch khác.",
          duplicateOf: {
            receiptId: duplicate.id,
            transactionId: duplicate.transactionId,
            title: duplicate.transaction.title,
            date: duplicate.transaction.actualDate ?? duplicate.transaction.expectedDate,
          },
        },
        { status: 409 }
      );
    }

    const receipt = await prisma.$transaction(async (tx) => {
      const productIds = await ensureProducts(tx, auth.family.id, items);
      const existing = await tx.receipt.findFirst({
        where: { familyId: auth.family.id, transactionId: id },
        select: { id: true },
      });

      const itemData = items.map((item, index) => ({
        familyId: auth.family.id,
        productId: productIds.get(normalizeProductName(item.rawName)) ?? null,
        rawName: item.rawName,
        quantity: item.quantity,
        unit: item.unit,
        unitPriceMinor: item.unitPriceMinor,
        amountMinor: item.amountMinor,
        sortOrder: index,
      }));

      if (existing) {
        await tx.receipt.update({
          where: { id: existing.id },
          data: {
            storeName,
            receiptDate,
            totalMinor,
            currency,
            sourceType,
            contentHash,
          },
        });
        await tx.receiptItem.deleteMany({ where: { receiptId: existing.id } });
        await tx.receiptItem.createMany({ data: itemData.map((item) => ({ ...item, receiptId: existing.id })) });
        return tx.receipt.findUniqueOrThrow({
          where: { id: existing.id },
          include: receiptInclude,
        });
      }

      return tx.receipt.create({
        data: {
          familyId: auth.family.id,
          transactionId: id,
          storeName,
          receiptDate,
          totalMinor,
          currency,
          sourceType,
          contentHash,
          createdById: auth.user.id,
          items: { create: itemData },
        },
        include: receiptInclude,
      });
    });

    return NextResponse.json({ success: true, data: receiptToDTO(receipt as ReceiptWithItems) });
  } catch (error) {
    return serverError("Lỗi lưu chi tiết bill", error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const transaction = await loadExpenseTransaction(auth.family.id, id);
    if (!transaction) return notFound("Không tìm thấy giao dịch");

    const receipt = await prisma.receipt.findFirst({
      where: { familyId: auth.family.id, transactionId: id },
      select: { id: true },
    });
    if (!receipt) return notFound("Giao dịch này chưa có chi tiết bill");

    await prisma.receipt.delete({ where: { id: receipt.id } });
    return NextResponse.json({ success: true, message: "Đã xóa chi tiết bill" });
  } catch (error) {
    return serverError("Lỗi xóa chi tiết bill", error);
  }
}
