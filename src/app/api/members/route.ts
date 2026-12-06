import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateOpaqueToken, hashPin } from "@/lib/auth";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { isValidUsername, normalizeUsername, slugifyUsername } from "@/lib/username";

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const members = await prisma.user.findMany({
    where: { familyId: auth.family.id, archivedAt: null },
    select: { id: true, username: true, name: true, role: true, avatar: true, color: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ success: true, data: members });
}

export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const rawPin = body.pin === undefined || body.pin === null ? "" : String(body.pin).trim();
    const pin = rawPin || null;
    const role = String(body.role ?? "ADULT");
    const avatar = body.avatar ? String(body.avatar) : "👤";
    const color = body.color ? String(body.color) : "blue";

    let username = normalizeUsername(String(body.username ?? ""));
    if (!username) username = slugifyUsername(name);

    if (!name || !username) return badRequest("Tên và tên đăng nhập là bắt buộc");
    if (!isValidUsername(username)) {
      return badRequest("Tên đăng nhập chỉ gồm chữ thường, số và dấu _, dài 2–20 ký tự");
    }
    if (pin !== null && !/^\d{4,12}$/.test(pin)) return badRequest("PIN phải là 4-12 chữ số");

    const existing = await prisma.user.findFirst({
      where: { familyId: auth.family.id, username },
    });
    if (existing) return badRequest("Tên đăng nhập này đã có trong nhà");

    const member = await prisma.user.create({
      data: {
        familyId: auth.family.id,
        username,
        name,
        role,
        // Không có PIN: khoá tạm bằng một chuỗi ngẫu nhiên, thành viên tự đặt PIN qua link mời.
        pinHash: hashPin(pin ?? generateOpaqueToken()),
        avatar,
        color,
      },
    });

    return NextResponse.json({
      success: true,
      data: { id: member.id, username: member.username, name: member.name, role: member.role, avatar: member.avatar, color: member.color },
    });
  } catch (error) {
    return serverError("Lỗi tạo thành viên mới", error);
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const id = String(body.id ?? "");
    if (!id) return badRequest("Thiếu id thành viên");

    const member = await prisma.user.findFirst({ where: { id, familyId: auth.family.id, archivedAt: null } });
    if (!member) return notFound("Không tìm thấy thành viên");

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.username !== undefined) {
      const username = normalizeUsername(String(body.username));
      if (!isValidUsername(username)) {
        return badRequest("Tên đăng nhập chỉ gồm chữ thường, số và dấu _, dài 2–20 ký tự");
      }
      const clash = await prisma.user.findFirst({
        where: { familyId: auth.family.id, username, id: { not: id } },
        select: { id: true },
      });
      if (clash) return badRequest("Tên đăng nhập này đã có trong nhà");
      data.username = username;
    }
    if (body.avatar !== undefined) data.avatar = String(body.avatar);
    if (body.color !== undefined) data.color = String(body.color);
    if (body.role !== undefined && member.role !== "OWNER") data.role = String(body.role);
    if (body.pin !== undefined) {
      const pin = String(body.pin).trim();
      if (!/^\d{4,12}$/.test(pin)) return badRequest("PIN phải là 4-12 chữ số");
      data.pinHash = hashPin(pin);
    }

    const updated = await prisma.user.update({ where: { id }, data });
    return NextResponse.json({ success: true, data: { id: updated.id } });
  } catch (error) {
    return serverError("Lỗi cập nhật thành viên", error);
  }
}

/**
 * Lưu trữ (archive) thành viên thay vì xóa cứng: dữ liệu giao dịch cũ được giữ nguyên.
 * Chủ nhà (OWNER) không thể bị lưu trữ.
 */
export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return badRequest("Thiếu id thành viên");

    if (id === auth.user.id) return badRequest("Bạn không thể tự lưu trữ chính mình");
    if (auth.user.role !== "OWNER") {
      // Bình đẳng, nhưng chỉ chủ nhà được lưu trữ người khác nếu họ là OWNER
    }

    const member = await prisma.user.findFirst({ where: { id, familyId: auth.family.id, archivedAt: null } });
    if (!member) return notFound("Không tìm thấy thành viên");
    if (member.role === "OWNER") return badRequest("Không thể lưu trữ chủ nhà");

    const now = new Date();
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { archivedAt: now } }),
      // Thu hồi mọi đường vào cũ của thành viên này.
      prisma.trustedDevice.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.inviteToken.updateMany({
        where: { userId: id, usedAt: null },
        data: { usedAt: now },
      }),
    ]);
    return NextResponse.json({ success: true, message: `Đã lưu trữ "${member.name}"` });
  } catch (error) {
    return serverError("Lỗi lưu trữ thành viên", error);
  }
}
