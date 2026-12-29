import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { normalizeProductName } from "@/lib/receipt-parser";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const name = String((body as Record<string, unknown> | null)?.name ?? "").trim();
    if (!name) return badRequest("Tên món không được để trống");
    if (name.length > 120) return badRequest("Tên món quá dài (tối đa 120 ký tự)");

    const product = await prisma.product.findFirst({
      where: { id, familyId: auth.family.id },
      select: { id: true },
    });
    if (!product) return notFound("Không tìm thấy món");

    const normalizedName = normalizeProductName(name);
    const duplicate = await prisma.product.findFirst({
      where: {
        familyId: auth.family.id,
        normalizedName,
        id: { not: product.id },
      },
      select: { id: true, name: true, normalizedName: true },
    });

    if (duplicate) {
      await prisma.$transaction([
        prisma.receiptItem.updateMany({
          where: { productId: product.id },
          data: { productId: duplicate.id },
        }),
        prisma.product.delete({ where: { id: product.id } }),
      ]);
      return NextResponse.json({ success: true, data: duplicate, merged: true });
    }

    const updated = await prisma.product.update({
      where: { id: product.id },
      data: { name, normalizedName },
      select: { id: true, name: true, normalizedName: true },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return serverError("Lỗi đổi tên món", error);
  }
}
