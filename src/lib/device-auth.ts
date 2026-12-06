// Đăng nhập 1 chạm bằng "thiết bị tin cậy": cookie dài hạn đổi lấy session mới.
// Token gốc chỉ nằm trong cookie httpOnly; DB chỉ giữ hash SHA-256.

import type { Family, User } from "@prisma/client";
import { prisma } from "./prisma";
import { createSessionToken, getDeviceToken, hashToken } from "./auth";

export type DeviceAuth = {
  auth: { user: User; family: Family };
  sessionToken: string;
};

export async function resolveDeviceAuth(): Promise<DeviceAuth | null> {
  const token = await getDeviceToken();
  if (!token) return null;

  const device = await prisma.trustedDevice.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { family: true } } },
  });
  if (!device) return null;
  if (device.revokedAt || device.expiresAt.getTime() <= Date.now() || device.user.archivedAt) {
    return null;
  }

  await prisma.trustedDevice.update({
    where: { id: device.id },
    data: { lastUsedAt: new Date() },
  });

  const { family, ...user } = device.user;
  return {
    auth: { user, family },
    sessionToken: createSessionToken(user.id, family.id),
  };
}

/** Dữ liệu người dùng trả về cho client sau khi đăng nhập. */
export function memberDTO(user: User, family: Family) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    avatar: user.avatar,
    color: user.color,
    family: {
      id: family.id,
      name: family.name,
      inviteCode: family.inviteCode,
      currency: family.currency,
      eurVndRate: family.eurVndRate,
      warningThreshold: family.warningThresholdMinor / 100,
      timezone: family.timezone,
    },
  };
}
