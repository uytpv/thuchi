import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Lấy danh sách thành viên gia đình
export async function GET() {
  try {
    const members = await prisma.user.findMany({
      where: { active: true },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        avatar: true,
        color: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ success: true, data: members });
  } catch (error) {
    console.error("Fetch members error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tải danh sách thành viên" },
      { status: 500 }
    );
  }
}

// Thêm thành viên mới (Vợ, Chồng, Con cái sau này, Quán...)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, name, role = "CHILD", pin = "1234", avatar = "👶", color = "blue" } = body;

    if (!username || !name) {
      return NextResponse.json(
        { success: false, error: "Tên và định danh tài khoản là bắt buộc" },
        { status: 400 }
      );
    }

    const cleanUsername = username.toLowerCase().trim().replace(/[^a-z0-9_]/g, "");

    const existing = await prisma.user.findUnique({
      where: { username: cleanUsername },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: "Tên đăng nhập này đã tồn tại" },
        { status: 400 }
      );
    }

    const newMember = await prisma.user.create({
      data: {
        username: cleanUsername,
        name,
        role,
        pin: pin.trim(),
        avatar,
        color,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: newMember.id,
        username: newMember.username,
        name: newMember.name,
        role: newMember.role,
        avatar: newMember.avatar,
        color: newMember.color,
      },
    });
  } catch (error) {
    console.error("Create member error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi tạo thành viên mới" },
      { status: 500 }
    );
  }
}
