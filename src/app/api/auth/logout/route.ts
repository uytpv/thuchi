import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ success: true, message: "Đã đăng xuất" });
  clearSessionCookie(response);
  return response;
}

export async function DELETE() {
  return POST();
}
