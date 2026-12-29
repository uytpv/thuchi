import { NextRequest, NextResponse } from "next/server";
import type { Family, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  clearDeviceCookie,
  createSessionToken,
  getDeviceToken,
  hashPin,
  SESSION_MAX_AGE,
  setDeviceCookie,
  setSessionCookie,
  verifyPin,
} from "@/lib/auth";
import { memberDTO } from "@/lib/device-auth";
import { issueTrustedDevice, revokeDeviceByToken } from "@/lib/trusted-device";
import {
  checkRateLimit,
  cleanupRateLimits,
  clearRateLimit,
  clientIp,
  LOGIN_ACCOUNT_POLICY,
  LOGIN_IP_POLICY,
  rateLimitKey,
  recordRateLimitFailure,
} from "@/lib/rate-limit";

function tooMany(retryAfterSec?: number) {
  const minutes = Math.max(1, Math.ceil((retryAfterSec ?? 900) / 60));
  return NextResponse.json(
    { success: false, error: `Sai quá nhiều lần. Vui lòng thử lại sau khoảng ${minutes} phút.` },
    { status: 429, headers: retryAfterSec ? { "Retry-After": String(retryAfterSec) } : undefined }
  );
}

/**
 * Đăng nhập bằng tên + PIN (mã nhà là tuỳ chọn).
 * Mọi lỗi xác thực trả cùng một thông báo để không lộ nhà/tên nào tồn tại.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const inviteCode = String(body.inviteCode ?? "").trim().toUpperCase();
    const username = String(body.username ?? "").trim().toLowerCase().slice(0, 40);
    const pin = String(body.pin ?? "").trim();

    if (!username || !pin || pin.length > 12 || !/^\d+$/.test(pin)) {
      return NextResponse.json(
        { success: false, error: "Cần nhập tên đăng nhập và PIN" },
        { status: 400 }
      );
    }

    const ip = clientIp(req);
    const ipKey = rateLimitKey("login:ip", ip);
    const accountKey = rateLimitKey("login:account", ip, username);

    const [ipLimit, accountLimit] = await Promise.all([
      checkRateLimit(ipKey),
      checkRateLimit(accountKey),
    ]);
    if (!ipLimit.allowed) return tooMany(ipLimit.retryAfterSec);
    if (!accountLimit.allowed) return tooMany(accountLimit.retryAfterSec);

    const invalid = async () => {
      await Promise.all([
        recordRateLimitFailure(ipKey, LOGIN_IP_POLICY),
        recordRateLimitFailure(accountKey, LOGIN_ACCOUNT_POLICY),
      ]);
      cleanupRateLimits();
      return NextResponse.json(
        { success: false, error: "Tên đăng nhập hoặc PIN không đúng" },
        { status: 401 }
      );
    };

    let family: Family | null = null;
    let member: User | null = null;

    if (inviteCode) {
      family = await prisma.family.findFirst({
        where: { inviteCode: { equals: inviteCode, mode: "insensitive" } },
      });
      if (!family) return invalid();

      member = await prisma.user.findFirst({
        where: { familyId: family.id, username, archivedAt: null },
      });
      if (!member || !verifyPin(pin, member.pinHash)) return invalid();
    } else {
      // Mã nhà bỏ trống: chỉ chấp nhận khi tên + PIN khớp đúng một thành viên.
      const candidates = await prisma.user.findMany({
        where: { username, archivedAt: null },
        include: { family: true },
        take: 20,
      });

      const matches = candidates.filter((candidate) => verifyPin(pin, candidate.pinHash));

      if (matches.length === 0) return invalid();
      if (matches.length > 1) {
        await Promise.all([
          recordRateLimitFailure(ipKey, LOGIN_IP_POLICY),
          recordRateLimitFailure(accountKey, LOGIN_ACCOUNT_POLICY),
        ]);
        cleanupRateLimits();
        return NextResponse.json(
          {
            success: false,
            error: "Có nhiều nhà dùng chung tên đăng nhập và PIN này. Hãy nhập thêm mã nhà.",
          },
          { status: 409 }
        );
      }

      member = matches[0];
      family = matches[0].family;
    }

    if (!member || !family) return invalid();

    await clearRateLimit(accountKey);

    // Nâng cấp PIN lưu thô (dữ liệu cũ) sang hash.
    if (!member.pinHash.startsWith("scrypt$")) {
      await prisma.user.update({ where: { id: member.id }, data: { pinHash: hashPin(pin) } });
    }

    // "Ghi nhớ thiết bị" là lựa chọn rõ ràng, mặc định tắt.
    // Bật: thiết bị tin cậy 1 năm + phiên 30 ngày.
    // Tắt: chỉ phiên ngắn 1 ngày; token thiết bị cũ (nếu có) bị thu hồi.
    const rememberDevice = body.rememberDevice === true;
    const sessionTtl = rememberDevice ? SESSION_MAX_AGE : 60 * 60 * 24;

    const token = createSessionToken(member.id, family.id, sessionTtl);
    const response = NextResponse.json({ success: true, data: memberDTO(member, family), token });

    if (rememberDevice) {
      const deviceToken = await issueTrustedDevice({
        familyId: family.id,
        userId: member.id,
        userAgent: req.headers.get("user-agent"),
        previousToken: await getDeviceToken(),
      });
      setDeviceCookie(response, deviceToken);
    } else {
      await revokeDeviceByToken(await getDeviceToken());
      clearDeviceCookie(response);
    }

    setSessionCookie(response, token, sessionTtl);
    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ success: false, error: "Lỗi đăng nhập" }, { status: 500 });
  }
}
