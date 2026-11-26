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

// Thêm thành viên mới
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

// Xóa thành viên & Tự động xử lý, đồng bộ toàn bộ dữ liệu liên quan
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const username = searchParams.get("username");

    if (!id && !username) {
      return NextResponse.json(
        { success: false, error: "Cần cung cấp id hoặc username của thành viên cần xóa" },
        { status: 400 }
      );
    }

    const member = await prisma.user.findFirst({
      where: {
        OR: [
          id ? { id } : {},
          username ? { username: username.toLowerCase().trim() } : {},
        ],
      },
    });

    if (!member) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy thành viên" },
        { status: 404 }
      );
    }

    const memberUsername = member.username.toLowerCase();

    // 1. Tìm các giao dịch liên quan đến thành viên này
    const relatedTransactions = await prisma.transaction.findMany({
      where: {
        OR: [
          { createdById: member.id },
          { payer: memberUsername },
          { beneficiary: memberUsername },
        ],
      },
    });

    // 2. Hoàn lại số dư tài khoản cho các giao dịch đã hoàn thành trước khi xóa
    for (const tx of relatedTransactions) {
      if (tx.status === "COMPLETED" && tx.accountId) {
        // Nếu là khoản thu -> trừ lại; nếu là khoản chi -> cộng lại
        const rollbackDelta = tx.type === "INCOME" ? -tx.amount : tx.amount;
        await prisma.account.update({
          where: { id: tx.accountId },
          data: { currentBalance: { increment: rollbackDelta } },
        }).catch(() => null);
      }
    }

    // 3. Xóa các giao dịch liên quan
    await prisma.transaction.deleteMany({
      where: {
        OR: [
          { createdById: member.id },
          { payer: memberUsername },
          { beneficiary: memberUsername },
        ],
      },
    });

    // 4. Xóa các quy tắc định kỳ liên quan
    await prisma.recurringRule.deleteMany({
      where: {
        OR: [
          { payer: memberUsername },
          { beneficiary: memberUsername },
        ],
      },
    });

    // 5. Xóa các tài khoản ngân hàng do thành viên này sở hữu (nếu có)
    await prisma.account.deleteMany({
      where: { owner: memberUsername },
    });

    // 6. Xóa bản ghi thành viên
    await prisma.user.delete({
      where: { id: member.id },
    });

    const response = NextResponse.json({
      success: true,
      message: `Đã xóa thành viên "${member.name}" và toàn bộ dữ liệu liên quan`,
    });

    // Nếu người bị xóa trùng với cookie đăng nhập hiện tại, xóa cookie
    const currentCookieUser = req.cookies.get("thuchi_user")?.value;
    if (currentCookieUser && currentCookieUser.toLowerCase() === memberUsername) {
      response.cookies.delete("thuchi_user");
    }

    return response;
  } catch (error) {
    console.error("Delete member error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi xóa thành viên và dữ liệu liên quan" },
      { status: 500 }
    );
  }
}
