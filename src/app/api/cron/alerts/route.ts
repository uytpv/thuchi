import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { generateAlertsForAllFamilies } from "@/lib/alerts";

function sameSecret(provided: string, expected: string): boolean {
  // Băm trước để hai chuỗi luôn cùng độ dài, rồi so sánh chống dò thời gian.
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Vercel Cron gọi endpoint này mỗi sáng.
 * Fail-closed: thiếu CRON_SECRET thì từ chối mọi lời gọi, không chạy công khai.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    console.error("Cron alerts bị từ chối: chưa đặt CRON_SECRET");
    return NextResponse.json(
      { success: false, error: "Cron chưa được cấu hình" },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const provided = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : (req.headers.get("x-cron-secret") ?? "").trim();

  if (!provided || !sameSecret(provided, secret)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await generateAlertsForAllFamilies();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Cron alerts error:", error);
    return NextResponse.json({ success: false, error: "Lỗi sinh cảnh báo" }, { status: 500 });
  }
}
