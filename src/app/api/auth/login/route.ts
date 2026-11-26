import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, pin } = body;

    if (!username) {
      return NextResponse.json(
        { success: false, error: "Vui lòng chọn tài khoản đăng nhập" },
        { status: 400 }
      );
    }

    const member = await prisma.user.findUnique({
      where: { username: username.toLowerCase().trim() },
    });

    if (!member) {
      return NextResponse.json(
        { success: false, error: "Tài khoản không tồn tại" },
        { status: 404 }
      );
    }

    // Kiểm tra mã PIN nếu tài khoản có cài đặt PIN
    if (member.pin && member.pin.trim() !== "") {
      if (!pin || pin.trim() !== member.pin.trim()) {
        return NextResponse.json(
          { success: false, error: "Mã PIN không chính xác" },
          { status: 401 }
        );
      }
    }

    const response = NextResponse.json({
      success: true,
      data: {
        id: member.id,
        username: member.username,
        name: member.name,
        role: member.role,
        avatar: member.avatar,
        color: member.color,
      },
    });

    // Lưu session vào HTTP-only cookie trong 30 ngày (thuận tiện trên điện thoại không cần đăng nhập lại mỗi lần mở)
    response.cookies.set("thuchi_user", member.username, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 ngày
      sameSite: "lax",
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi đăng nhập" },
      { status: 500 }
    );
  }
}

// Đăng xuất
export async function DELETE() {
  const response = NextResponse.json({ success: true, message: "Đã đăng xuất" });
  response.cookies.delete("thuchi_user");
  return response;
}
