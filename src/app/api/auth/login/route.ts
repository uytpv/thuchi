import { NextRequest, NextResponse } from "next/server";
import type { Family, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  createSessionToken,
  getDeviceToken,
  hashPin,
  setDeviceCookie,
  setSessionCookie,
  verifyPin,
} from "@/lib/auth";
import { clearLoginFailures, loginRateLimit, recordLoginFailure } from "@/lib/api";
import { memberDTO } from "@/lib/device-auth";
import { issueTrustedDevice } from "@/lib/trusted-device";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const inviteCode = String(body.inviteCode ?? "").trim().toUpperCase();
    const username = String(body.username ?? "").trim().toLowerCase();
    const pin = String(body.pin ?? "").trim();

    if (!username || !pin) {
      return NextResponse.json(
        { success: false, error: "Cần nhập tên đăng nhập và PIN" },
        { status: 400 }
      );
    }

    // Không nhớ mã nhà: tìm nhà theo cặp tên đăng nhập + PIN.
    const rateKey = `${inviteCode || "*"}:${username}`;
    const limit = loginRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        { success: false, error: `Sai quá nhiều lần. Thử lại sau ${limit.retryAfterSec} giây.` },
        { status: 429 }
      );
    }

    let family: Family | null = null;
    let member: User | null = null;

    if (inviteCode) {
      family = await prisma.family.findUnique({ where: { inviteCode } });
      if (!family) {
        recordLoginFailure(rateKey);
        return NextResponse.json({ success: false, error: "Mã nhà không đúng" }, { status: 404 });
      }

      member = await prisma.user.findFirst({
        where: { familyId: family.id, username, archivedAt: null },
      });

      if (!member || !verifyPin(pin, member.pinHash)) {
        recordLoginFailure(rateKey);
        return NextResponse.json(
          { success: false, error: "Tên đăng nhập hoặc PIN không đúng" },
          { status: 401 }
        );
      }
    } else {
      // Mã nhà bỏ trống: chỉ chấp nhận khi tên + PIN khớp đúng một thành viên.
      const candidates = await prisma.user.findMany({
        where: { username, archivedAt: null },
        include: { family: true },
        take: 20,
      });

      const matches = candidates.filter((candidate) => verifyPin(pin, candidate.pinHash));

      if (matches.length === 0) {
        recordLoginFailure(rateKey);
        return NextResponse.json(
          { success: false, error: "Tên đăng nhập hoặc PIN không đúng" },
          { status: 401 }
        );
      }

      if (matches.length > 1) {
        recordLoginFailure(rateKey);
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

    if (!member || !family) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy nhà phù hợp" },
        { status: 401 }
      );
    }

    clearLoginFailures(rateKey);

    // Nâng cấp PIN lưu thô (dữ liệu cũ) sang hash
    if (!member.pinHash.startsWith("scrypt$")) {
      await prisma.user.update({ where: { id: member.id }, data: { pinHash: hashPin(pin) } });
    }

    const token = createSessionToken(member.id, family.id);
    const response = NextResponse.json({ success: true, data: memberDTO(member, family) });

    // Thiết bị tin cậy: lần sau hết session chỉ cần mở app là vào.
    const deviceToken = await issueTrustedDevice({
      familyId: family.id,
      userId: member.id,
      userAgent: req.headers.get("user-agent"),
      previousToken: await getDeviceToken(),
    });

    setSessionCookie(response, token);
    setDeviceCookie(response, deviceToken);
    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ success: false, error: "Lỗi đăng nhập" }, { status: 500 });
  }
}
