import { NextResponse } from "next/server";
import { getAuth, serverError, unauthorized } from "@/lib/api";
import { todayISO } from "@/lib/dates";
import { buildFamilyExport, exportFileName } from "@/lib/family-export";

/** Tải toàn bộ dữ liệu của nhà dưới dạng JSON. */
export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const data = await buildFamilyExport(auth.family.id);
    const filename = exportFileName(auth.family.name, todayISO(auth.family.timezone));

    return new NextResponse(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return serverError("Lỗi xuất dữ liệu", error);
  }
}
