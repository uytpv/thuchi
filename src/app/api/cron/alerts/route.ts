import { NextRequest, NextResponse } from "next/server";
import { generateAlertsForAllFamilies } from "@/lib/alerts";

/** Vercel Cron gọi endpoint này mỗi sáng. Bảo vệ bằng header Authorization: Bearer $CRON_SECRET */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") ?? "";
  const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : req.headers.get("x-cron-secret");

  if (secret && provided !== secret) {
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
