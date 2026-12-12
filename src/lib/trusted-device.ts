// Thiết bị tin cậy: cấp/thu hồi token dài hạn dùng cho đăng nhập 1 chạm.
// DB chỉ lưu hash SHA-256; token gốc nằm trong cookie httpOnly của thiết bị.

import { prisma } from "./prisma";
import {
  deviceLabelFromUserAgent,
  generateOpaqueToken,
  hashToken,
} from "./auth";

export const DEVICE_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 năm
export const MAX_DEVICES_PER_USER = 10;

/**
 * Cấp một thiết bị tin cậy mới. Nếu trình duyệt đã có token cũ (đăng nhập lại),
 * token cũ bị thu hồi để không tồn tại hai chìa khóa song song.
 */
export async function issueTrustedDevice(input: {
  familyId: string;
  userId: string;
  userAgent?: string | null;
  previousToken?: string | null;
}): Promise<string> {
  const now = new Date();

  if (input.previousToken) {
    await prisma.trustedDevice.updateMany({
      where: { tokenHash: hashToken(input.previousToken), revokedAt: null },
      data: { revokedAt: now },
    });
  }

  const token = generateOpaqueToken();
  await prisma.trustedDevice.create({
    data: {
      familyId: input.familyId,
      userId: input.userId,
      tokenHash: hashToken(token),
      label: deviceLabelFromUserAgent(input.userAgent),
      userAgent: input.userAgent?.slice(0, 500) ?? null,
      expiresAt: new Date(Date.now() + DEVICE_TTL_MS),
    },
  });

  // Giữ tối đa 10 thiết bị gần nhất cho mỗi người.
  const stale = await prisma.trustedDevice.findMany({
    where: { userId: input.userId, revokedAt: null },
    orderBy: { lastUsedAt: "desc" },
    skip: MAX_DEVICES_PER_USER,
    select: { id: true },
  });
  if (stale.length > 0) {
    await prisma.trustedDevice.updateMany({
      where: { id: { in: stale.map((d) => d.id) } },
      data: { revokedAt: now },
    });
  }

  cleanupTrustedDevices();
  return token;
}

/**
 * Dọn bản ghi thiết bị đã thu hồi/hết hạn quá 30 ngày để bảng không phình mãi.
 * Gọi không chờ kết quả; lỗi dọn dẹp không ảnh hưởng đăng nhập.
 */
export function cleanupTrustedDevices(): void {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  void prisma.trustedDevice
    .deleteMany({
      where: {
        OR: [
          { revokedAt: { not: null, lt: cutoff } },
          { expiresAt: { lt: cutoff } },
        ],
      },
    })
    .catch(() => undefined);
}

/** Thu hồi thiết bị theo token gốc trong cookie. */
export async function revokeDeviceByToken(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await prisma.trustedDevice.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
