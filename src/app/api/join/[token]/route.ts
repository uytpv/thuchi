import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, serverError } from "@/lib/api";
import {
  createSessionToken,
  getDeviceToken,
  hashPin,
  hashToken,
  setDeviceCookie,
  setSessionCookie,
} from "@/lib/auth";
import { memberDTO } from "@/lib/device-auth";
import { issueTrustedDevice } from "@/lib/trusted-device";

const PIN_PATTERN = /^\d{6,12}$/;

async function findUsableInvite(token: string) {
  if (!token) return null;
  const invite = await prisma.inviteToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true, family: true },
  });
  if (!invite) return null;
  if (invite.usedAt) return null;
  if (invite.expiresAt.getTime() <= Date.now()) return null;
  if (invite.user.archivedAt) return null;
  return invite;
}

function gone() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Link không còn hiệu lực. Nhờ chủ nhà tạo link mới trong Cài đặt → Thành viên & lời mời.",
    },
    { status: 410 }
  );
}

/** Xem trước link: tên nhà + người được mời. Không lộ mã nhà hay dữ liệu khác. */
export async function GET(_req: NextRequest, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const invite = await findUsableInvite(token);
    if (!invite) return gone();

    return NextResponse.json({
      success: true,
      data: {
        familyName: invite.family.name,
        memberName: invite.user.name,
        memberAvatar: invite.user.avatar,
        purpose: invite.purpose === "RESET" ? "RESET" : "INVITE",
        expiresAt: invite.expiresAt,
      },
    });
  } catch (error) {
    return serverError("Lỗi kiểm tra link", error);
  }
}

/**
 * Chấp nhận link mời / link đặt lại PIN: đặt PIN, đánh dấu link đã dùng,
 * rồi đăng nhập luôn và ghi nhớ thiết bị này.
 * Link đặt lại PIN thu hồi các thiết bị tin cậy cũ của thành viên.
 */
export async function POST(req: NextRequest, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const body = await req.json();
    const pin = String(body.pin ?? "").trim();

    if (!PIN_PATTERN.test(pin)) {
      return badRequest("PIN phải là 6–12 chữ số");
    }

    const invite = await findUsableInvite(token);
    if (!invite) return gone();

    // Chỉ một người được dùng link: đánh dấu trước khi đổi PIN.
    const now = new Date();
    const claimed = await prisma.inviteToken.updateMany({
      where: { id: invite.id, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count === 0) return gone();

    if (invite.purpose === "RESET") {
      await prisma.trustedDevice.updateMany({
        where: { userId: invite.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    const [member] = await prisma.$transaction([
      prisma.user.update({
        where: { id: invite.userId },
        data: { pinHash: hashPin(pin) },
      }),
      prisma.inviteToken.updateMany({
        where: { userId: invite.userId, usedAt: null, id: { not: invite.id } },
        data: { usedAt: now },
      }),
    ]);

    const deviceToken = await issueTrustedDevice({
      familyId: invite.familyId,
      userId: member.id,
      userAgent: req.headers.get("user-agent"),
      previousToken: await getDeviceToken(),
    });

    const response = NextResponse.json({
      success: true,
      data: memberDTO(member, invite.family),
    });
    setSessionCookie(response, createSessionToken(member.id, invite.familyId));
    setDeviceCookie(response, deviceToken);
    return response;
  } catch (error) {
    return serverError("Lỗi dùng link", error);
  }
}
