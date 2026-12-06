import { NextResponse } from "next/server";
import { getAuth } from "@/lib/api";

export async function GET() {
  const auth = await getAuth();
  if (!auth) {
    return NextResponse.json({ success: true, data: null });
  }

  return NextResponse.json({
    success: true,
    data: {
      id: auth.user.id,
      username: auth.user.username,
      name: auth.user.name,
      role: auth.user.role,
      avatar: auth.user.avatar,
      color: auth.user.color,
      family: {
        id: auth.family.id,
        name: auth.family.name,
        inviteCode: auth.family.inviteCode,
        currency: auth.family.currency,
        eurVndRate: auth.family.eurVndRate,
        warningThreshold: auth.family.warningThresholdMinor / 100,
        timezone: auth.family.timezone,
      },
    },
  });
}
