// Helper dùng chung cho API: xác thực theo session + gia đình, chuẩn hóa lỗi.

import { NextResponse } from "next/server";
import type { Family, User } from "@prisma/client";
import { prisma } from "./prisma";
import { getSession, verifyPin } from "./auth";
import {
  checkRateLimit,
  clearRateLimit,
  PIN_POLICY,
  recordRateLimitFailure,
} from "./rate-limit";

export type AuthContext = {
  user: User;
  family: Family;
};

/** Trả về user + family nếu session hợp lệ và user còn hoạt động. */
export async function getAuth(): Promise<AuthContext | null> {
  const session = await getSession();
  if (!session) return null;

  const user = await prisma.user.findFirst({
    where: { id: session.userId, familyId: session.familyId, archivedAt: null },
    include: { family: true },
  });
  if (!user) return null;

  const { family, ...rest } = user;
  return { user: rest, family };
}

export function unauthorized() {
  return NextResponse.json({ success: false, error: "Bạn cần đăng nhập" }, { status: 401 });
}

export function forbidden(message = "Bạn không có quyền thực hiện thao tác này") {
  return NextResponse.json({ success: false, error: message }, { status: 403 });
}

export function badRequest(message: string) {
  return NextResponse.json({ success: false, error: message }, { status: 400 });
}

export function notFound(message = "Không tìm thấy dữ liệu") {
  return NextResponse.json({ success: false, error: message }, { status: 404 });
}

export function serverError(message: string, error: unknown) {
  console.error(message, error);
  return NextResponse.json({ success: false, error: message }, { status: 500 });
}

// ---------------------------------------------------------------------------
// Ma trận quyền tối giản
// ---------------------------------------------------------------------------
// OWNER : quản trị thành viên/vai trò/lời mời, sửa cài đặt nhà, xuất dữ liệu,
//         xoá nhà. Thao tác phá huỷ luôn cần nhập lại PIN hiện tại.
// Thành viên khác: nhập/sửa dữ liệu thu chi, xem và thu hồi thiết bị trong nhà,
//         chỉ đổi PIN của chính mình (sau khi nhập PIN hiện tại).

export function isOwner(auth: AuthContext): boolean {
  return auth.user.role === "OWNER";
}

/** Trả về response 403 nếu không phải chủ nhà, null nếu hợp lệ. */
export function requireOwner(auth: AuthContext): NextResponse | null {
  if (isOwner(auth)) return null;
  return forbidden("Chỉ chủ nhà mới có thể thực hiện thao tác này");
}

/** Nhập lại PIN hiện tại của chính người đang đăng nhập (có giới hạn dò PIN). */
export async function verifyCurrentPin(auth: AuthContext, pin: unknown): Promise<boolean> {
  if (typeof pin !== "string" || !/^\d{4,12}$/.test(pin.trim())) return false;
  const key = `pin:${auth.user.id}`;
  const limit = await checkRateLimit(key);
  if (!limit.allowed) return false;
  const ok = await verifyPin(pin.trim(), auth.user.pinHash);
  if (ok) {
    await clearRateLimit(key);
  } else {
    await recordRateLimitFailure(key, PIN_POLICY);
  }
  return ok;
}
