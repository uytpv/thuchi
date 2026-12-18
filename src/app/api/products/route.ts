import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuth, serverError, unauthorized } from "@/lib/api";

/** Danh sách món của nhà để gợi ý tên khi nhập chi tiết bill. */
export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const products = await prisma.product.findMany({
      where: { familyId: auth.family.id },
      select: { id: true, name: true, normalizedName: true, aliases: true },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ success: true, data: products });
  } catch (error) {
    return serverError("Lỗi tải danh sách món", error);
  }
}
