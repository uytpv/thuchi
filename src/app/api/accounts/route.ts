import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { getBalances } from "@/lib/balances";
import { parseAmountToMinor } from "@/lib/money";
import { accountToDTO } from "@/lib/dto";

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
    const accounts = await prisma.account.findMany({
      where: { familyId: auth.family.id, archivedAt: null },
      include: { owner: { select: { username: true, name: true, archivedAt: true } } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    const categories = await prisma.category.findMany({
      where: { familyId: auth.family.id, archivedAt: null },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });

    return NextResponse.json({
      success: true,
      data: {
        accounts: accounts.map((acc) => accountToDTO(acc, balances.get(acc.id)?.balanceMinor)),
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          type: c.type,
          icon: c.icon,
          color: c.color,
        })),
        setting: {
          eurVndRate: auth.family.eurVndRate,
          warningThreshold: auth.family.warningThresholdMinor / 100,
        },
      },
    });
  } catch (error) {
    return serverError("Lỗi tải thông tin tài khoản", error);
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const currency = body.currency === "VND" ? "VND" : "EUR";
    const ownerUsername = String(body.owner ?? "").trim().toLowerCase();

    if (!name) return badRequest("Tên ví là bắt buộc");

    const owner = ownerUsername
      ? await prisma.user.findFirst({ where: { familyId: auth.family.id, username: ownerUsername, archivedAt: null } })
      : null;

    const initialMinor =
      parseAmountToMinor(body.initialBalance ?? body.currentBalance ?? 0, currency) ??
      parseAmountToMinor(0, currency) ??
      0;

    const account = await prisma.account.create({
      data: {
        familyId: auth.family.id,
        name,
        ownerId: owner?.id ?? null,
        currency,
        initialBalanceMinor: initialMinor,
        icon: body.icon ? String(body.icon) : null,
        accountNumber: body.accountNumber ? String(body.accountNumber).trim() : null,
        color: body.color ? String(body.color) : currency === "VND" ? "emerald" : "blue",
      },
      include: { owner: { select: { username: true, name: true, archivedAt: true } } },
    });

    return NextResponse.json({ success: true, data: accountToDTO(account, initialMinor) });
  } catch (error) {
    return serverError("Lỗi tạo ví mới", error);
  }
}

export async function PUT(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();

    // Cài đặt chung của gia đình
    if (body.eurVndRate !== undefined || body.warningThreshold !== undefined) {
      await prisma.family.update({
        where: { id: auth.family.id },
        data: {
          eurVndRate: body.eurVndRate !== undefined ? Math.max(1, Math.round(Number(body.eurVndRate))) : undefined,
          warningThresholdMinor:
            body.warningThreshold !== undefined
              ? parseAmountToMinor(body.warningThreshold, "EUR") ?? auth.family.warningThresholdMinor
              : undefined,
        },
      });
    }

    const accountId = body.accountId ? String(body.accountId) : null;
    if (!accountId) {
      return NextResponse.json({ success: true, message: "Đã lưu cài đặt" });
    }

    const account = await prisma.account.findFirst({
      where: { id: accountId, familyId: auth.family.id, archivedAt: null },
    });
    if (!account) return notFound("Không tìm thấy ví");

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.icon !== undefined) data.icon = body.icon ? String(body.icon) : null;
    if (body.color !== undefined) data.color = body.color ? String(body.color) : null;
    if (body.accountNumber !== undefined) data.accountNumber = body.accountNumber ? String(body.accountNumber).trim() : null;
    if (body.owner !== undefined) {
      const owner = await prisma.user.findFirst({
        where: { familyId: auth.family.id, username: String(body.owner).toLowerCase(), archivedAt: null },
      });
      data.ownerId = owner?.id ?? null;
    }
    if (body.reservedAmount !== undefined) {
      data.reservedAmountMinor = Math.max(0, parseAmountToMinor(body.reservedAmount, account.currency) ?? 0);
    }
    if (body.warningThreshold !== undefined) {
      data.warningThresholdMinor =
        body.warningThreshold === null || body.warningThreshold === ""
          ? null
          : parseAmountToMinor(body.warningThreshold, account.currency);
    }

    // Số dư đầu kỳ: đặt tuyệt đối
    if (body.initialBalance !== undefined) {
      data.initialBalanceMinor = parseAmountToMinor(body.initialBalance, account.currency) ?? account.initialBalanceMinor;
    }

    // Đối soát theo số dư ngân hàng thực tế: điều chỉnh initialBalance
    if (body.currentBalance !== undefined && body.initialBalance === undefined) {
      const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
      const actual = parseAmountToMinor(body.currentBalance, account.currency);
      const computed = balances.get(account.id)?.balanceMinor ?? account.initialBalanceMinor;
      if (actual !== null) {
        data.initialBalanceMinor = account.initialBalanceMinor + (actual - computed);
      }
    }

    await prisma.account.update({ where: { id: account.id }, data });
    return NextResponse.json({ success: true, message: "Đã cập nhật ví" });
  } catch (error) {
    return serverError("Lỗi cập nhật tài khoản", error);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return badRequest("Thiếu id ví");

    const account = await prisma.account.findFirst({ where: { id, familyId: auth.family.id, archivedAt: null } });
    if (!account) return notFound("Không tìm thấy ví");

    await prisma.account.update({ where: { id }, data: { archivedAt: new Date() } });
    return NextResponse.json({ success: true, message: `Đã lưu trữ ví "${account.name}"` });
  } catch (error) {
    return serverError("Lỗi lưu trữ ví", error);
  }
}
