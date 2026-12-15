// Kiểm tra dữ liệu đầu vào dùng chung cho API.
// Mọi khóa ngoại phải thuộc đúng nhà của phiên đăng nhập.

import { prisma } from "./prisma";
import { isValidISODate } from "./dates";

export const LIMITS = {
  title: 160,
  notes: 2000,
  iban: 34,
  viite: 20,
  virtualBarcode: 60,
  payeeName: 120,
  memberName: 80,
  familyName: 80,
  accountName: 60,
  accountNumber: 40,
  categoryName: 40,
  username: 20,
  pin: 12,
} as const;

/** Ngày hợp lệ và nằm trong khoảng ứng dụng chấp nhận (tránh năm 0001/9999). */
export function isReasonableISODate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const iso = value.slice(0, 10);
  if (!isValidISODate(iso)) return false;
  const year = Number(iso.slice(0, 4));
  return year >= 1900 && year <= 2100;
}

/** Chuẩn hoá ngày từ client: cắt 10 ký tự; trả null nếu rỗng. */
export function readDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const iso = String(value).slice(0, 10);
  return isReasonableISODate(iso) ? iso : null;
}

/**
 * Giá trị đặc biệt của ô "người trả / người nhận".
 * "chung" (Gia đình chung) và chuỗi rỗng nghĩa là không gắn với một thành viên cụ thể.
 */
export function memberLookupName(value: unknown): string | null {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized || normalized === "chung" || normalized === "gia_dinh_chung") return null;
  return normalized;
}

export function tooLong(value: string, max: number): boolean {
  return value.length > max;
}

/** IBAN: bỏ khoảng trắng, viết hoa; chỉ chữ/số, tối đa 34 ký tự. */
export function normalizeIban(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const iban = String(value).replace(/\s+/g, "").toUpperCase();
  if (!iban) return null;
  if (iban.length > LIMITS.iban || !/^[A-Z0-9]+$/.test(iban)) return null;
  return iban;
}

export async function accountInFamily(familyId: string, id: string, opts?: { includeArchived?: boolean }) {
  return prisma.account.findFirst({
    where: { id, familyId, ...(opts?.includeArchived ? {} : { archivedAt: null }) },
    select: { id: true, name: true, currency: true, archivedAt: true },
  });
}

export async function categoryInFamily(familyId: string, id: string) {
  return prisma.category.findFirst({
    where: { id, familyId, archivedAt: null },
    select: { id: true, name: true, type: true },
  });
}

export async function userInFamily(familyId: string, id: string, opts?: { includeArchived?: boolean }) {
  return prisma.user.findFirst({
    where: { id, familyId, ...(opts?.includeArchived ? {} : { archivedAt: null }) },
    select: { id: true, username: true, name: true, role: true, archivedAt: true },
  });
}

export async function scheduledItemInFamily(familyId: string, id: string) {
  return prisma.scheduledItem.findFirst({
    where: { id, familyId, archivedAt: null },
    select: { id: true, title: true, type: true, currency: true, accountId: true, toAccountId: true, categoryId: true },
  });
}

/** Danh mục phải cùng loại với giao dịch (INCOME/EXPENSE); TRANSFER không gắn danh mục. */
export function categoryMatchesType(categoryType: string, txType: string): boolean {
  if (txType === "TRANSFER") return false;
  return categoryType === txType;
}
