import { NextRequest, NextResponse } from "next/server";
import {
  forbidden,
  getAuth,
  requireOwner,
  serverError,
  unauthorized,
  verifyCurrentPin,
} from "@/lib/api";
import { todayISO } from "@/lib/dates";
import { buildFamilyExport, exportFileName } from "@/lib/family-export";
import { writeFamilyAudit } from "@/lib/family-audit";

/**
 * Tải toàn bộ dữ liệu của nhà dưới dạng JSON.
 * Chỉ chủ nhà và phải nhập lại PIN — dữ liệu gồm toàn bộ sổ của gia đình.
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const denied = requireOwner(auth);
  if (denied) return denied;

  try {
    const body = await req.json().catch(() => ({}));
    if (!(await verifyCurrentPin(auth, body.pin))) {
      return forbidden("PIN hiện tại không đúng");
    }

    const data = await buildFamilyExport(auth.family.id);
    const filename = exportFileName(auth.family.name, todayISO(auth.family.timezone));

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: "EXPORT",
      targetType: "family",
      targetId: auth.family.id,
      detail: { transactions: data.transactions.length, format: data.format },
    });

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

/** Không còn xuất dữ liệu bằng link trực tiếp (tránh lộ khi mất thiết bị). */
export async function GET() {
  return NextResponse.json(
    { success: false, error: "Hãy dùng nút Tải JSON trong Cài đặt và nhập lại PIN." },
    { status: 405 }
  );
}
