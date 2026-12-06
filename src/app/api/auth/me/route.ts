import { NextResponse } from "next/server";
import { getAuth } from "@/lib/api";
import { memberDTO, resolveDeviceAuth } from "@/lib/device-auth";
import { clearDeviceCookie, getDeviceToken, setSessionCookie } from "@/lib/auth";

export async function GET() {
  let auth = await getAuth();
  let newSessionToken: string | null = null;

  // Không có session nhưng thiết bị đã tin cậy: tự đăng nhập lại (1 chạm).
  if (!auth) {
    const device = await resolveDeviceAuth();
    if (device) {
      auth = device.auth;
      newSessionToken = device.sessionToken;
    }
  }

  const response = NextResponse.json({
    success: true,
    data: auth ? memberDTO(auth.user, auth.family) : null,
  });

  if (newSessionToken) setSessionCookie(response, newSessionToken);
  if (!auth && (await getDeviceToken())) clearDeviceCookie(response);

  return response;
}
