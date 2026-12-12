import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { LIMITS, tooLong } from "@/lib/validation";

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const categories = await prisma.category.findMany({
    where: { familyId: auth.family.id, archivedAt: null },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });

  return NextResponse.json({ success: true, data: categories });
}

export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const type = body.type === "INCOME" ? "INCOME" : "EXPENSE";
    if (!name) return badRequest("Tên danh mục là bắt buộc");
    if (tooLong(name, LIMITS.categoryName)) return badRequest("Tên danh mục quá dài");

    const existing = await prisma.category.findFirst({ where: { familyId: auth.family.id, name, type } });
    if (existing) return badRequest("Danh mục này đã tồn tại");

    const category = await prisma.category.create({
      data: {
        familyId: auth.family.id,
        name,
        type,
        icon: body.icon ? String(body.icon).slice(0, 40) : null,
        color: body.color ? String(body.color).slice(0, 20) : "gray",
      },
    });

    return NextResponse.json({ success: true, data: category });
  } catch (error) {
    return serverError("Lỗi tạo danh mục", error);
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const id = String(body.id ?? "");
    if (!id) return badRequest("Thiếu id danh mục");

    const category = await prisma.category.findFirst({ where: { id, familyId: auth.family.id } });
    if (!category) return notFound("Không tìm thấy danh mục");

    let name: string | undefined;
    if (body.name !== undefined) {
      name = String(body.name).trim();
      if (!name || tooLong(name, LIMITS.categoryName)) return badRequest("Tên danh mục không hợp lệ");
    }

    await prisma.category.update({
      where: { id },
      data: {
        name,
        icon: body.icon !== undefined ? (body.icon ? String(body.icon).slice(0, 40) : null) : undefined,
        color: body.color !== undefined ? (body.color ? String(body.color).slice(0, 20) : null) : undefined,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("Lỗi cập nhật danh mục", error);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return badRequest("Thiếu id danh mục");

    const category = await prisma.category.findFirst({ where: { id, familyId: auth.family.id } });
    if (!category) return notFound("Không tìm thấy danh mục");

    await prisma.category.update({ where: { id }, data: { archivedAt: new Date() } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("Lỗi lưu trữ danh mục", error);
  }
}
