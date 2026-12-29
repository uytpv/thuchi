// Xác thực: PIN băm bằng scrypt, session là token ký HMAC (không cần thư viện ngoài).

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";

export const SESSION_COOKIE = "thuchi_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 ngày

export const DEVICE_COOKIE = "thuchi_device";
export const DEVICE_MAX_AGE = 60 * 60 * 24 * 365; // 1 năm — thiết bị tin cậy

export type SessionPayload = {
  userId: string;
  familyId: string;
  exp: number; // epoch seconds
};

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) {
    throw new Error("Thiếu SESSION_SECRET (tối thiểu 16 ký tự) trong biến môi trường");
  }
  return value;
}

// ---------------------------------------------------------------------------
// PIN
// ---------------------------------------------------------------------------

/** Chuỗi băm dạng: scrypt$<saltHex>$<hashHex> */
export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pin.normalize("NFKC"), salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPin(pin: string, stored: string | null | undefined): boolean {
  if (!stored) return false;

  // Hỗ trợ dữ liệu cũ (PIN lưu thô) để migrate dần
  if (!stored.startsWith("scrypt$")) {
    const a = Buffer.from(String(pin));
    const b = Buffer.from(stored);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  const [, saltHex, hashHex] = stored.split("$");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(pin.normalize("NFKC"), Buffer.from(saltHex, "hex"), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// ---------------------------------------------------------------------------
// Session token
// ---------------------------------------------------------------------------

const b64url = (buf: Buffer | string) =>
  Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function sign(data: string): string {
  return b64url(createHmac("sha256", secret()).update(data).digest());
}

export function createSessionToken(userId: string, familyId: string, ttlSeconds = SESSION_MAX_AGE): string {
  const payload: SessionPayload = {
    userId,
    familyId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function readSessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = sign(body);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()) as SessionPayload;
    if (!payload?.userId || !payload?.familyId) return null;
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Đọc session hiện tại từ cookie hoặc Authorization: Bearer <token>. */
export async function getSession(): Promise<SessionPayload | null> {
  const hdrs = await headers();
  const authHeader = hdrs.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = readSessionToken(authHeader.slice(7).trim());
    if (bearer) return bearer;
  }
  const store = await cookies();
  return readSessionToken(store.get(SESSION_COOKIE)?.value);
}

function cookieOptions(maxAge: number = SESSION_MAX_AGE) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  maxAge: number = SESSION_MAX_AGE
) {
  response.cookies.set(SESSION_COOKIE, token, cookieOptions(maxAge));
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
}

// ---------------------------------------------------------------------------
// Thiết bị tin cậy (đăng nhập 1 chạm)
// ---------------------------------------------------------------------------

/** Token ngẫu nhiên 256-bit, chỉ trả về một lần cho client. */
export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Chỉ lưu hash SHA-256 của token trong DB. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function setDeviceCookie(response: NextResponse, token: string) {
  response.cookies.set(DEVICE_COOKIE, token, cookieOptions(DEVICE_MAX_AGE));
}

export function clearDeviceCookie(response: NextResponse) {
  response.cookies.set(DEVICE_COOKIE, "", { ...cookieOptions(DEVICE_MAX_AGE), maxAge: 0 });
}

export async function getDeviceToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(DEVICE_COOKIE)?.value ?? null;
}

/** Nhãn thân thiện cho danh sách thiết bị, suy ra từ User-Agent. */
export function deviceLabelFromUserAgent(ua: string | null | undefined): string {
  const s = ua ?? "";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\//.test(s)
    ? "Opera"
    : /Chrome\//.test(s)
    ? "Chrome"
    : /Firefox\//.test(s)
    ? "Firefox"
    : /Safari\//.test(s)
    ? "Safari"
    : "Trình duyệt";

  const os = /iPhone/.test(s)
    ? "iPhone"
    : /iPad/.test(s)
    ? "iPad"
    : /Android/.test(s)
    ? "Android"
    : /Windows/.test(s)
    ? "Windows"
    : /Mac OS X/.test(s)
    ? "Mac"
    : /Linux/.test(s)
    ? "Linux"
    : "Thiết bị";

  return `${browser} · ${os}`;
}

/** Sinh mã mời nhà: 8 ký tự, bỏ các ký tự dễ nhầm (0/O, 1/I). */
export function generateInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  return Array.from(bytes)
    .map((b) => alphabet[b % alphabet.length])
    .join("");
}

export function generateBetaCode(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}
