import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSessionToken, generateInviteCode, hashPin, setSessionCookie } from "@/lib/auth";
import { badRequest, getAuth, serverError, unauthorized } from "@/lib/api";
import { isValidUsername, normalizeUsername } from "@/lib/username";
import { LIMITS, tooLong } from "@/lib/validation";
import {
  checkRateLimit,
  clientIp,
  rateLimitKey,
  recordRateLimitHit,
  SIGNUP_IP_POLICY,
} from "@/lib/rate-limit";

const DEFAULT_CATEGORIES = [
  { name: "Lương & Thù lao", type: "INCOME", icon: "briefcase", color: "green" },
  { name: "Doanh thu quán", type: "INCOME", icon: "store", color: "amber" },
  { name: "Thu nhập khác", type: "INCOME", icon: "coins", color: "blue" },
  { name: "Tiền nhà & Mặt bằng", type: "EXPENSE", icon: "home", color: "red" },
  { name: "Tiền điện & Tiện ích", type: "EXPENSE", icon: "zap", color: "yellow" },
  { name: "Bảo hiểm & Phương tiện", type: "EXPENSE", icon: "car", color: "orange" },
  { name: "Trả góp & Nợ", type: "EXPENSE", icon: "credit-card", color: "rose" },
  { name: "Sinh hoạt & Ăn uống", type: "EXPENSE", icon: "shopping-cart", color: "indigo" },
];

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const members = await prisma.user.findMany({
    where: { familyId: auth.family.id, archivedAt: null },
    select: { id: true, username: true, name: true, role: true, avatar: true, color: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    success: true,
    data: {
      id: auth.family.id,
      name: auth.family.name,
      inviteCode: auth.family.inviteCode,
      currency: auth.family.currency,
      eurVndRate: auth.family.eurVndRate,
      warningThreshold: auth.family.warningThresholdMinor / 100,
      timezone: auth.family.timezone,
      members,
    },
  });
}

/**
 * Tạo nhà mới (đăng ký lần đầu).
 * - Giới hạn theo IP để tránh tạo nhà rác.
 * - Production bắt buộc có BETA_CODE; thiếu biến này thì đóng đăng ký (fail-closed).
 * - PIN nhà mới tối thiểu 6 chữ số.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    const signupKey = rateLimitKey("signup:ip", ip);
    const limit = await checkRateLimit(signupKey);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Bạn đã tạo quá nhiều nhà. Thử lại sau khoảng ${Math.max(
            1,
            Math.ceil((limit.retryAfterSec ?? 3600) / 60)
          )} phút.`,
        },
        { status: 429 }
      );
    }
    await recordRateLimitHit(signupKey, SIGNUP_IP_POLICY);

    const body = await req.json();
    const familyName = String(body.familyName ?? "").trim();
    const name = String(body.name ?? "").trim();
    const username = normalizeUsername(String(body.username ?? ""));
    const pin = String(body.pin ?? "").trim();
    const betaCode = String(body.betaCode ?? "").trim();

    if (!familyName || !name || !username) {
      return badRequest("Cần nhập tên nhà, tên của bạn và tên đăng nhập");
    }
    if (
      tooLong(familyName, LIMITS.familyName) ||
      tooLong(name, LIMITS.memberName) ||
      tooLong(username, LIMITS.username)
    ) {
      return badRequest("Tên quá dài");
    }
    if (!isValidUsername(username)) {
      return badRequest("Tên đăng nhập chỉ gồm chữ thường, số và dấu _, dài 2–20 ký tự");
    }
    if (!/^\d{6,12}$/.test(pin)) return badRequest("PIN phải là 6–12 chữ số");

    const requiredBeta = process.env.BETA_CODE?.trim();
    if (!requiredBeta) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          {
            success: false,
            error: "Đăng ký nhà mới đang tạm đóng. Vui lòng liên hệ người quản lý ứng dụng để nhận mã beta.",
          },
          { status: 403 }
        );
      }
    } else if (betaCode.toUpperCase() !== requiredBeta.toUpperCase()) {
      return badRequest("Mã beta không đúng hoặc đã hết hiệu lực");
    }

    // Chống trùng mã mời
    let inviteCode = generateInviteCode();
    for (let i = 0; i < 5; i++) {
      const exists = await prisma.family.findUnique({ where: { inviteCode } });
      if (!exists) break;
      inviteCode = generateInviteCode();
    }

    const family = await prisma.family.create({
      data: {
        name: familyName,
        inviteCode,
        categories: { create: DEFAULT_CATEGORIES },
        accounts: {
          create: {
            name: "Tiền mặt",
            currency: "EUR",
            initialBalanceMinor: 0,
            icon: "wallet",
            color: "gray",
          },
        },
        users: {
          create: {
            username,
            name,
            role: "OWNER",
            pinHash: hashPin(pin),
            avatar: "👤",
            color: "blue",
          },
        },
      },
      include: { users: true },
    });

    const owner = family.users[0];
    const token = createSessionToken(owner.id, family.id);

    const response = NextResponse.json({
      success: true,
      data: {
        family: { id: family.id, name: family.name, inviteCode: family.inviteCode },
        user: { id: owner.id, username: owner.username, name: owner.name, role: owner.role },
      },
    });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return serverError("Lỗi tạo nhà mới", error);
  }
}
