import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  getAuth,
  notFound,
  requireOwner,
  serverError,
  unauthorized,
} from "@/lib/api";
import { getBalances } from "@/lib/balances";
import { parseAmountToMinor } from "@/lib/money";
import { accountToDTO } from "@/lib/dto";
import { LIMITS, memberLookupName, tooLong } from "@/lib/validation";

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
    const ownerUsername = memberLookupName(body.owner) ?? "";

    if (!name) return badRequest("Tên ví là bắt buộc");
    if (tooLong(name, LIMITS.accountName)) return badRequest("Tên ví quá dài");
    const accountNumber = body.accountNumber ? String(body.accountNumber).trim() : null;
    if (accountNumber && tooLong(accountNumber, LIMITS.accountNumber)) {
      return badRequest("Số tài khoản quá dài");
    }
    const owner = ownerUsername
      ? await prisma.user.findFirst({
          where: { familyId: auth.family.id, username: ownerUsername, archivedAt: null },
        })
      : null;
    if (ownerUsername && !owner) return badRequest("Người sở hữu ví không thuộc nhà này");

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
        icon: body.icon ? String(body.icon).slice(0, 40) : null,
        accountNumber,
        color: body.color ? String(body.color).slice(0, 20) : currency === "VND" ? "emerald" : "blue",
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
    const accountId = body.accountId ? String(body.accountId) : null;
    const isFamilySettings =
      !accountId && (body.eurVndRate !== undefined || body.warningThreshold !== undefined);

    // Cài đặt chung của gia đình: chỉ chủ nhà.
    if (isFamilySettings) {
      const denied = requireOwner(auth);
      if (denied) return denied;

      let eurVndRate: number | undefined;
      if (body.eurVndRate !== undefined) {
        const rate = Math.round(Number(body.eurVndRate));
        if (!Number.isFinite(rate) || rate < 1 || rate > 1_000_000_000) {
          return badRequest("Tỷ giá không hợp lệ");
        }
        eurVndRate = rate;
      }
      let warningThresholdMinor: number | undefined;
      if (body.warningThreshold !== undefined) {
        const minor = parseAmountToMinor(body.warningThreshold, "EUR");
        if (minor === null || minor < 0) return badRequest("Ngưỡng an toàn không hợp lệ");
        warningThresholdMinor = minor;
      }

      await prisma.family.update({
        where: { id: auth.family.id },
        data: { eurVndRate, warningThresholdMinor },
      });
    }

    if (!accountId) {
      return NextResponse.json({ success: true, message: "Đã lưu cài đặt" });
    }

    const account = await prisma.account.findFirst({
      where: { id: accountId, familyId: auth.family.id, archivedAt: null },
    });
    if (!account) return notFound("Không tìm thấy ví");

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || tooLong(name, LIMITS.accountName)) return badRequest("Tên ví không hợp lệ");
      data.name = name;
    }
    if (body.icon !== undefined) data.icon = body.icon ? String(body.icon).slice(0, 40) : null;
    if (body.color !== undefined) data.color = body.color ? String(body.color).slice(0, 20) : null;
    if (body.accountNumber !== undefined) {
      const accountNumber = body.accountNumber ? String(body.accountNumber).trim() : null;
      if (accountNumber && tooLong(accountNumber, LIMITS.accountNumber)) {
        return badRequest("Số tài khoản quá dài");
      }
      data.accountNumber = accountNumber;
    }
    if (body.owner !== undefined) {
      const ownerUsername = String(body.owner).trim().toLowerCase();
      const owner = ownerUsername
        ? await prisma.user.findFirst({
            where: { familyId: auth.family.id, username: ownerUsername, archivedAt: null },
          })
        : null;
      if (ownerUsername && !owner) return badRequest("Người sở hữu ví không thuộc nhà này");
      data.ownerId = owner?.id ?? null;
    }
    if (body.reservedAmount !== undefined) {
      const reserved = parseAmountToMinor(body.reservedAmount, account.currency);
      if (reserved === null || reserved < 0) return badRequest("Tiền để dành không hợp lệ");
      data.reservedAmountMinor = reserved;
    }
    if (body.warningThreshold !== undefined) {
      if (body.warningThreshold === null || body.warningThreshold === "") {
        data.warningThresholdMinor = null;
      } else {
        const threshold = parseAmountToMinor(body.warningThreshold, account.currency);
        if (threshold === null || threshold < 0) return badRequest("Ngưỡng cảnh báo không hợp lệ");
        data.warningThresholdMinor = threshold;
      }
    }

    // Số dư đầu kỳ: đặt tuyệt đối
    if (body.initialBalance !== undefined) {
      const initial = parseAmountToMinor(body.initialBalance, account.currency);
      if (initial === null) return badRequest("Số dư đầu kỳ không hợp lệ");
      data.initialBalanceMinor = initial;
    }

    // Đối soát theo số dư ngân hàng thực tế: điều chỉnh initialBalance
    if (body.currentBalance !== undefined && body.initialBalance === undefined) {
      const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
      const actual = parseAmountToMinor(body.currentBalance, account.currency);
      const computed = balances.get(account.id)?.balanceMinor ?? account.initialBalanceMinor;
      if (actual === null) return badRequest("Số dư hiện tại không hợp lệ");
      data.initialBalanceMinor = account.initialBalanceMinor + (actual - computed);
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
