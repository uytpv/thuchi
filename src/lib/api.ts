// Helper dùng chung cho API: xác thực theo session + gia đình, chuẩn hóa lỗi.

import { NextResponse } from "next/server";
import type { Family, User } from "@prisma/client";
import { prisma } from "./prisma";
import { getSession } from "./auth";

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
// Giới hạn số lần đăng nhập sai (in-memory, đủ cho quy mô một app gia đình)
// ---------------------------------------------------------------------------

type Attempt = { count: number; firstAt: number; blockedUntil?: number };

const attempts = new Map<string, Attempt>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const BLOCK_MS = 15 * 60 * 1000;

export function loginRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = attempts.get(key);

  if (entry?.blockedUntil && entry.blockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.blockedUntil - now) / 1000) };
  }

  if (!entry || now - entry.firstAt > WINDOW_MS) {
    attempts.set(key, { count: 0, firstAt: now });
    return { allowed: true };
  }

  return { allowed: entry.count < MAX_ATTEMPTS, retryAfterSec: Math.ceil((entry.firstAt + WINDOW_MS - now) / 1000) };
}

export function recordLoginFailure(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.firstAt > WINDOW_MS) {
    attempts.set(key, { count: 1, firstAt: now });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) entry.blockedUntil = now + BLOCK_MS;
}

export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
