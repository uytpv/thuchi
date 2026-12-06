import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const account = await prisma.account.findFirst({ where: { id, familyId: auth.family.id, archivedAt: null } });
    if (!account) return notFound("Không tìm thấy ví");

    const remaining = await prisma.account.count({ where: { familyId: auth.family.id, archivedAt: null } });
    if (remaining <= 1) return badRequest("Không thể lưu trữ ví cuối cùng của gia đình");

    await prisma.account.update({ where: { id }, data: { archivedAt: new Date() } });
    return NextResponse.json({ success: true, message: `Đã lưu trữ ví "${account.name}"` });
  } catch (error) {
    return serverError("Lỗi lưu trữ ví", error);
  }
}
