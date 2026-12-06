import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import {
  clearDeviceCookie,
  clearSessionCookie,
  getDeviceToken,
  hashToken,
} from "@/lib/auth";

/** Danh sách thiết bị đã ghi nhớ trong nhà (mọi thành viên đều xem và thu hồi được). */
export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const token = await getDeviceToken();
    const currentHash = token ? hashToken(token) : null;

    const devices = await prisma.trustedDevice.findMany({
      where: {
        familyId: auth.family.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastUsedAt: "desc" },
      select: {
        id: true,
        tokenHash: true,
        label: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
        user: { select: { id: true, name: true, username: true, avatar: true } },
      },
    });

    return NextResponse.json({
      success: true,
      data: devices.map(({ tokenHash, ...device }) => ({
        ...device,
        current: Boolean(currentHash) && tokenHash === currentHash,
      })),
    });
  } catch (error) {
    return serverError("Lỗi tải danh sách thiết bị", error);
  }
}

/** Thu hồi một thiết bị. Nếu là thiết bị hiện tại thì đăng xuất luôn. */
export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return notFound("Thiếu thiết bị cần thu hồi");

    const device = await prisma.trustedDevice.findFirst({
      where: { id, familyId: auth.family.id },
      select: { id: true, tokenHash: true },
    });
    if (!device) return notFound("Không tìm thấy thiết bị");

    await prisma.trustedDevice.update({
      where: { id: device.id },
      data: { revokedAt: new Date() },
    });

    const token = await getDeviceToken();
    const isCurrent = token !== null && device.tokenHash === hashToken(token);

    const response = NextResponse.json({
      success: true,
      data: { id: device.id, loggedOut: isCurrent },
    });
    if (isCurrent) {
      clearSessionCookie(response);
      clearDeviceCookie(response);
    }
    return response;
  } catch (error) {
    return serverError("Lỗi thu hồi thiết bị", error);
  }
}
