import { NextResponse } from "next/server";
import {
  clearDeviceCookie,
  clearSessionCookie,
  getDeviceToken,
} from "@/lib/auth";
import { revokeDeviceByToken } from "@/lib/trusted-device";

/**
 * Đăng xuất: xoá session VÀ thu hồi thiết bị tin cậy của trình duyệt này.
 * Nhờ vậy /api/auth/me không tự đăng nhập lại bằng chìa khoá cũ.
 */
export async function POST() {
  const deviceToken = await getDeviceToken();
  await revokeDeviceByToken(deviceToken);

  const response = NextResponse.json({ success: true, message: "Đã đăng xuất" });
  clearSessionCookie(response);
  clearDeviceCookie(response);
  return response;
}

export async function DELETE() {
  return POST();
}
