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

function appOrigin(req: NextRequest): string {
  const origin = req.nextUrl.origin;
  if (origin && origin !== "null") return origin.replace(/\/+$/, "");
  const configured = process.env.APP_URL?.trim();
  return (configured || "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Chủ nhà tạo link đặt lại PIN một lần cho thành viên (thay vì gõ PIN mới hộ).
 * Link sống 3 ngày, dùng một lần; link cũ chưa dùng của người đó bị vô hiệu hoá.
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const denied = requireOwner(auth);
  if (denied) return denied;

  try {
    const body = await req.json();
    const id = String(body.id ?? "").trim();
    if (!id) return badRequest("Thiếu thành viên cần đặt lại PIN");
    if (!(await verifyCurrentPin(auth, body.pin))) {
      return forbidden("PIN hiện tại không đúng");
    }

    const member = await prisma.user.findFirst({
      where: { id, familyId: auth.family.id, archivedAt: null },
      select: { id: true, name: true, username: true, avatar: true },
    });
    if (!member) return notFound("Không tìm thấy thành viên");
    if (member.id === auth.user.id) {
      return badRequest("Hãy dùng mục Đổi PIN của tôi trong Cài đặt");
    }

    const token = generateOpaqueToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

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
          purpose: "RESET",
          expiresAt,
        },
      }),
    ]);

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: "PIN_RESET",
      targetType: "user",
      targetId: member.id,
      detail: { expiresAt: expiresAt.toISOString() },
    });

    return NextResponse.json({
      success: true,
      data: {
        url: `${appOrigin(req)}/join/${token}`,
        expiresAt,
        days: 3,
        member,
      },
    });
  } catch (error) {
    return serverError("Lỗi tạo link đặt lại PIN", error);
  }
}
