import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const cookieUser = req.cookies.get("thuchi_user")?.value;

    if (!cookieUser) {
      return NextResponse.json({ success: true, data: null });
    }

    const member = await prisma.user.findUnique({
      where: { username: cookieUser },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        avatar: true,
        color: true,
      },
    });

    return NextResponse.json({ success: true, data: member || null });
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json({ success: true, data: null });
  }
}
