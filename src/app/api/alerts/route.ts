import { NextRequest, NextResponse } from "next/server";
import { getAuth, unauthorized } from "@/lib/api";
import { loadAlerts } from "@/lib/alerts";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const alerts = await loadAlerts(auth.family.id, 50);
  return NextResponse.json({ success: true, data: alerts });
}

/** Đánh dấu đã đọc (id cụ thể hoặc tất cả). */
export async function PATCH(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const body = await req.json().catch(() => ({}));
  const id = body.id ? String(body.id) : null;

  await prisma.alert.updateMany({
    where: { familyId: auth.family.id, readAt: null, ...(id ? { id } : {}) },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (id) {
    await prisma.alert.deleteMany({ where: { id, familyId: auth.family.id } });
  } else {
    await prisma.alert.deleteMany({ where: { familyId: auth.family.id } });
  }

  return NextResponse.json({ success: true });
}
