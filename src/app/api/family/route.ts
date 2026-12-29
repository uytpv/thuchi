import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  getAuth,
  requireOwner,
  serverError,
  unauthorized,
  verifyCurrentPin,
} from "@/lib/api";
import { clearDeviceCookie, clearSessionCookie } from "@/lib/auth";
import { CURRENCIES, parseAmountToMinor, parseExchangeRates } from "@/lib/money";
import { writeFamilyAudit } from "@/lib/family-audit";
import { LIMITS, tooLong } from "@/lib/validation";

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const members = await prisma.user.findMany({
    where: { familyId: auth.family.id, archivedAt: null },
    select: { id: true, username: true, name: true, role: true, avatar: true, color: true },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    success: true,
    data: {
      id: auth.family.id,
      name: auth.family.name,
      inviteCode: auth.family.inviteCode,
      currency: auth.family.currency,
      eurVndRate: auth.family.eurVndRate,
      exchangeRates: parseExchangeRates(auth.family.exchangeRates, auth.family.eurVndRate),
      warningThreshold: auth.family.warningThresholdMinor / 100,
      timezone: auth.family.timezone,
      members,
    },
  });
}

/**
 * Cập nhật cài đặt chung của nhà — chỉ chủ nhà.
 * Không cho đổi mã mời tại đây (mã mời là định danh đăng nhập của cả nhà).
 */
export async function PATCH(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const denied = requireOwner(auth);
  if (denied) return denied;

  try {
    const body = await req.json();
    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || tooLong(name, LIMITS.familyName)) return badRequest("Tên nhà không hợp lệ");
      data.name = name;
    }
    if (body.currency !== undefined) {
      const curr = String(body.currency).trim().toUpperCase();
      if (!CURRENCIES.includes(curr as (typeof CURRENCIES)[number])) {
        return badRequest("Tiền tệ chính không hợp lệ");
      }
      data.currency = curr;
    }
    if (body.exchangeRates !== undefined && typeof body.exchangeRates === "object" && body.exchangeRates !== null) {
      const current = parseExchangeRates(auth.family.exchangeRates, auth.family.eurVndRate);
      const next: Record<string, number> = { ...current };
      for (const c of CURRENCIES) {
        if (c === "EUR") continue;
        const rawVal = (body.exchangeRates as Record<string, unknown>)[c];
        if (rawVal !== undefined) {
          const val = Number(rawVal);
          if (!Number.isFinite(val) || val <= 0 || val > 1_000_000_000) {
            return badRequest(`Tỷ giá ${c} không hợp lệ`);
          }
          next[c] = val;
        }
      }
      data.exchangeRates = JSON.stringify(next);
      if (next.VND) {
        data.eurVndRate = Math.round(next.VND);
      }
    }
    if (body.eurVndRate !== undefined) {
      const rate = Math.round(Number(body.eurVndRate));
      if (!Number.isFinite(rate) || rate < 1 || rate > 1_000_000_000) {
        return badRequest("Tỷ giá không hợp lệ");
      }
      data.eurVndRate = rate;
    }
    if (body.warningThreshold !== undefined) {
      const minor = parseAmountToMinor(body.warningThreshold, "EUR");
      if (minor === null || minor < 0) return badRequest("Ngưỡng an toàn không hợp lệ");
      data.warningThresholdMinor = minor;
    }
    if (body.timezone !== undefined) {
      const tz = String(body.timezone).trim();
      try {
        new Intl.DateTimeFormat("en-CA", { timeZone: tz });
        data.timezone = tz;
      } catch {
        return badRequest("Múi giờ không hợp lệ");
      }
    }

    if (Object.keys(data).length === 0) return badRequest("Không có thay đổi nào");

    const family = await prisma.family.update({ where: { id: auth.family.id }, data });

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: "SETTINGS_UPDATE",
      targetType: "family",
      targetId: auth.family.id,
      detail: { fields: Object.keys(data) },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: family.id,
        name: family.name,
        eurVndRate: family.eurVndRate,
        warningThreshold: family.warningThresholdMinor / 100,
        timezone: family.timezone,
      },
    });
  } catch (error) {
    return serverError("Lỗi cập nhật cài đặt nhà", error);
  }
}

/**
 * Xoá vĩnh viễn toàn bộ dữ liệu của nhà (quyền được xoá dữ liệu – GDPR).
 * Chỉ chủ nhà, phải nhập lại PIN và gõ đúng tên nhà.
 */
export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  if (auth.user.role !== "OWNER") return forbidden("Chỉ chủ nhà mới có thể xoá toàn bộ dữ liệu");

  try {
    const body = await req.json().catch(() => ({}));
    const confirmName = String(body.confirmName ?? "").trim();
    if (!confirmName) return badRequest("Hãy gõ đúng tên nhà để xác nhận xoá");
    if (confirmName !== auth.family.name) {
      return badRequest("Tên nhà không khớp. Dữ liệu chưa bị xoá.");
    }
    if (!(await verifyCurrentPin(auth, body.pin))) {
      return forbidden("PIN hiện tại không đúng. Dữ liệu chưa bị xoá.");
    }

    // Ghi log vận hành trước khi xoá; bảng audit của nhà sẽ cascade theo nhà.
    console.warn(
      `[family-delete] family=${auth.family.id} actor=${auth.user.id} name=${auth.family.name}`
    );

    // Xoá Family; các bảng con đều có onDelete: Cascade.
    await prisma.family.delete({ where: { id: auth.family.id } });

    const response = NextResponse.json({
      success: true,
      message: "Đã xoá toàn bộ dữ liệu của nhà",
    });
    clearSessionCookie(response);
    clearDeviceCookie(response);
    return response;
  } catch (error) {
    return serverError("Lỗi xoá dữ liệu nhà", error);
  }
}
