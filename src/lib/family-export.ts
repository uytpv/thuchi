// Xuất toàn bộ dữ liệu của một nhà ra JSON (quyền được mang dữ liệu đi – GDPR).
// Không bao giờ xuất pinHash hay bất kỳ bí mật phiên đăng nhập nào.

import { prisma } from "./prisma";
import { isValidISODate } from "./dates";

export type FamilyExport = {
  format: "thuchi-export";
  version: 1;
  exportedAt: string;
  family: Record<string, unknown>;
  members: Record<string, unknown>[];
  accounts: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  scheduledItems: Record<string, unknown>[];
  occurrenceOverrides: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  receipts: Record<string, unknown>[];
  receiptItems: Record<string, unknown>[];
  products: Record<string, unknown>[];
  alerts: Record<string, unknown>[];
  importBatches: Record<string, unknown>[];
};

export async function buildFamilyExport(familyId: string): Promise<FamilyExport> {
  const family = await prisma.family.findUnique({ where: { id: familyId } });
  if (!family) throw new Error("Không tìm thấy nhà");

  const [users, accounts, categories, scheduledItems, overrides, transactions, alerts, importBatches, receipts, receiptItems, products] =
    await Promise.all([
      prisma.user.findMany({
        where: { familyId },
        select: {
          id: true,
          username: true,
          name: true,
          role: true,
          avatar: true,
          color: true,
          createdAt: true,
          archivedAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.account.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.category.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.scheduledItem.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.occurrenceOverride.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.transaction.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.alert.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.importBatch.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.receipt.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
      prisma.receiptItem.findMany({
        where: { familyId },
        orderBy: [{ receiptId: "asc" }, { sortOrder: "asc" }],
      }),
      prisma.product.findMany({ where: { familyId }, orderBy: { createdAt: "asc" } }),
    ]);

  return {
    format: "thuchi-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    family: {
      id: family.id,
      name: family.name,
      inviteCode: family.inviteCode,
      timezone: family.timezone,
      currency: family.currency,
      eurVndRate: family.eurVndRate,
      warningThresholdMinor: family.warningThresholdMinor,
      createdAt: family.createdAt,
      updatedAt: family.updatedAt,
    },
    members: users,
    accounts,
    categories,
    scheduledItems,
    occurrenceOverrides: overrides,
    transactions,
    receipts,
    receiptItems,
    products,
    alerts,
    importBatches,
  };
}

/** Tên tệp an toàn, không dấu, kèm ngày xuất. */
export function exportFileName(familyName: string, date: string): string {
  const slug = familyName
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  const safeDate = isValidISODate(date) ? date : "export";
  return `thuchi-${slug || "du-lieu"}-${safeDate}.json`;
}
