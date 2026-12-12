import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  getAuth,
  notFound,
  requireOwner,
  serverError,
  unauthorized,
  verifyCurrentPin,
} from "@/lib/api";
import { generateOpaqueToken, hashToken } from "@/lib/auth";
import { writeFamilyAudit } from "@/lib/family-audit";

const DEFAULT_DAYS = 7;
const MAX_DAYS = 30;

/** Ưu tiên địa chỉ người dùng đang mở, để link LAN (điện thoại) vẫn đúng. */
function appOrigin(req: NextRequest): string {
  const origin = req.nextUrl.origin;
  if (origin && origin !== "null") return origin.replace(/\/+$/, "");
  const configured = process.env.APP_URL?.trim();
  return (configured || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Tạo link mời dùng một lần cho một thành viên. Chỉ chủ nhà + PIN hiện tại.
 * Link cũ chưa dùng của cùng người bị vô hiệu hoá — mỗi lúc chỉ có một link sống.
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const denied = requireOwner(auth);
  if (denied) return denied;

  try {
    const body = await req.json();
    const userId = String(body.userId ?? "").trim();
    if (!userId) return badRequest("Thiếu thành viên cần mời");
    if (!(await verifyCurrentPin(auth, body.pin))) {
      return forbidden("PIN hiện tại không đúng");
    }

    const requestedDays = Number(body.days ?? DEFAULT_DAYS);
    const days = Number.isFinite(requestedDays)
      ? Math.min(MAX_DAYS, Math.max(1, Math.floor(requestedDays)))
      : DEFAULT_DAYS;

    const member = await prisma.user.findFirst({
      where: { id: userId, familyId: auth.family.id, archivedAt: null },
      select: { id: true, name: true, username: true, avatar: true },
    });
    if (!member) return notFound("Không tìm thấy thành viên");

    const token = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const now = new Date();

    await prisma.$transaction([
      prisma.inviteToken.updateMany({
        where: { userId: member.id, usedAt: null },
        data: { usedAt: now },
      }),
      prisma.inviteToken.create({
        data: {
          familyId: auth.family.id,
          userId: member.id,
          createdById: auth.user.id,
          tokenHash: hashToken(token),
          purpose: "INVITE",
          expiresAt,
        },
      }),
    ]);

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: "INVITE",
      targetType: "user",
      targetId: member.id,
      detail: { days, expiresAt: expiresAt.toISOString() },
    });

    return NextResponse.json({
      success: true,
      data: {
        url: `${appOrigin(req)}/join/${token}`,
        expiresAt,
        days,
        member,
      },
    });
  } catch (error) {
    return serverError("Lỗi tạo link mời", error);
  }
}
