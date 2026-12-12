// Giới hạn tần suất bền vững trong Postgres — dùng chung giữa các tiến trình
// serverless của Vercel, thay cho Map trong bộ nhớ (mỗi instance một bản).
//
// Khoá luôn được băm SHA-256 để không lưu IP/tên đăng nhập thô trong bảng.

import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "./prisma";

export type RateLimitPolicy = {
  /** Số lần tối đa trong một cửa sổ. */
  max: number;
  /** Độ dài cửa sổ, mili giây. */
  windowMs: number;
  /** Thời gian khoá sau khi vượt ngưỡng, mili giây. */
  blockMs: number;
};

export type RateLimitResult = { allowed: boolean; retryAfterSec?: number };

/** Lấy IP từ header của Vercel/proxy; không tin dữ liệu do client tự gửi. */
export function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim().slice(0, 64);
  return req.headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}

/** Khoá đã băm: scope|ip|username. */
export function rateLimitKey(scope: string, ip: string, identifier = ""): string {
  return createHash("sha256")
    .update(`${scope}|${ip}|${identifier.toLowerCase().slice(0, 80)}`)
    .digest("hex");
}

export async function checkRateLimit(key: string): Promise<RateLimitResult> {
  const row = await prisma.rateLimit.findUnique({ where: { key } });
  if (!row) return { allowed: true };

  const now = Date.now();
  if (row.blockedUntil && row.blockedUntil.getTime() > now) {
    return { allowed: false, retryAfterSec: Math.ceil((row.blockedUntil.getTime() - now) / 1000) };
  }
  return { allowed: true };
}

export async function recordRateLimitFailure(key: string, policy: RateLimitPolicy): Promise<void> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - policy.windowMs);
  const row = await prisma.rateLimit.findUnique({ where: { key } });

  if (!row || row.windowStart < windowStart) {
    await prisma.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, windowStart: now },
      update: { count: 1, windowStart: now, blockedUntil: null },
    });
    return;
  }

  const count = row.count + 1;
  const blockedUntil =
    count >= policy.max
      ? new Date(now.getTime() + policy.blockMs)
      : row.blockedUntil && row.blockedUntil > now
      ? row.blockedUntil
      : null;

  await prisma.rateLimit.update({ where: { key }, data: { count, blockedUntil } });
}

/** Ghi một lượt dùng (kể cả thành công) — dùng cho đăng ký nhà mới. */
export const recordRateLimitHit = recordRateLimitFailure;

export async function clearRateLimit(key: string): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key } }).catch(() => undefined);
}

/** Dọn bản ghi quá cũ; gọi không chờ kết quả sau mỗi lần đăng nhập. */
export function cleanupRateLimits(): void {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  void prisma.rateLimit
    .deleteMany({ where: { updatedAt: { lt: cutoff }, blockedUntil: null } })
    .catch(() => undefined);
}

export const LOGIN_IP_POLICY: RateLimitPolicy = {
  max: 30,
  windowMs: 15 * 60 * 1000,
  blockMs: 15 * 60 * 1000,
};

export const LOGIN_ACCOUNT_POLICY: RateLimitPolicy = {
  max: 8,
  windowMs: 15 * 60 * 1000,
  blockMs: 15 * 60 * 1000,
};

export const SIGNUP_IP_POLICY: RateLimitPolicy = {
  max: 5,
  windowMs: 60 * 60 * 1000,
  blockMs: 60 * 60 * 1000,
};

export const INVITE_POLICY: RateLimitPolicy = {
  max: 20,
  windowMs: 10 * 60 * 1000,
  blockMs: 10 * 60 * 1000,
};

/** Nhập lại PIN cho thao tác nhạy cảm — khoá theo người dùng. */
export const PIN_POLICY: RateLimitPolicy = {
  max: 8,
  windowMs: 15 * 60 * 1000,
  blockMs: 15 * 60 * 1000,
};
