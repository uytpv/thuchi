import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateOpaqueToken, hashPin } from "@/lib/auth";
import {
  badRequest,
  forbidden,
  getAuth,
  isOwner,
  notFound,
  requireOwner,
  serverError,
  unauthorized,
  verifyCurrentPin,
} from "@/lib/api";
import { isValidUsername, normalizeUsername, slugifyUsername } from "@/lib/username";
import { addDaysISO, todayISO } from "@/lib/dates";
import { minorToNumber, toEurMinor } from "@/lib/money";
import { generateOccurrences } from "@/lib/schedule";
import { writeFamilyAudit } from "@/lib/family-audit";
import { LIMITS, tooLong } from "@/lib/validation";

const MEMBER_SELECT = {
  id: true,
  username: true,
  name: true,
  role: true,
  avatar: true,
  color: true,
  createdAt: true,
} as const;

/** Chủ nhà không thể bị gán lại/đổi vai trò; không ai tự nâng mình thành OWNER. */
const ASSIGNABLE_ROLES = new Set(["ADULT", "PARENT", "CHILD", "BUSINESS"]);
const PIN_PATTERN = /^\d{6,12}$/;

export async function GET(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const { searchParams } = new URL(req.url);
    const previewFor = searchParams.get("preview");

    // Xem trước ảnh hưởng trước khi lưu trữ: chỉ chủ nhà.
    if (previewFor) {
      if (!isOwner(auth)) return forbidden("Chỉ chủ nhà mới xem được ảnh hưởng khi lưu trữ thành viên");

      const member = await prisma.user.findFirst({
        where: { id: previewFor, familyId: auth.family.id },
        select: { ...MEMBER_SELECT, archivedAt: true },
      });
      if (!member) return notFound("Không tìm thấy thành viên");

      const [accounts, transactionCount, scheduled] = await Promise.all([
        prisma.account.findMany({
          where: { familyId: auth.family.id, ownerId: member.id, archivedAt: null },
          select: { id: true, name: true, currency: true },
          orderBy: { createdAt: "asc" },
        }),
        prisma.transaction.count({
          where: {
            familyId: auth.family.id,
            archivedAt: null,
            OR: [{ payerId: member.id }, { beneficiaryId: member.id }],
          },
        }),
        prisma.scheduledItem.findMany({
          where: {
            familyId: auth.family.id,
            archivedAt: null,
            OR: [{ payerId: member.id }, { beneficiaryId: member.id }],
          },
          select: {
            id: true,
            title: true,
            type: true,
            amountMinor: true,
            currency: true,
            active: true,
            recurrence: true,
            startDate: true,
            dayOfWeek: true,
            daysOfMonth: true,
            monthOfYear: true,
            endType: true,
            endCount: true,
            endDate: true,
            skipDates: true,
            shiftToBusinessDay: true,
          },
          orderBy: [{ active: "desc" }, { createdAt: "asc" }],
        }),
      ]);

      const today = todayISO(auth.family.timezone);
      const horizon = addDaysISO(today, 30);
      let incomeEurMinor = 0;
      let expenseEurMinor = 0;
      const scheduledPreview = scheduled.map((item) => {
        const occurrences = item.active ? generateOccurrences(item, today, horizon) : [];
        const eachEurMinor = toEurMinor(item.amountMinor, item.currency, auth.family.eurVndRate);
        if (item.active && item.type === "INCOME") incomeEurMinor += eachEurMinor * occurrences.length;
        if (item.active && item.type === "EXPENSE") expenseEurMinor += eachEurMinor * occurrences.length;
        return {
          id: item.id,
          title: item.title,
          type: item.type,
          amount: minorToNumber(item.amountMinor, item.currency),
          currency: item.currency,
          active: item.active,
          next30Count: occurrences.length,
        };
      });

      return NextResponse.json({
        success: true,
        data: {
          member,
          accounts,
          transactionCount,
          scheduled: scheduledPreview,
          impact30: {
            income: minorToNumber(incomeEurMinor, "EUR"),
            expense: minorToNumber(expenseEurMinor, "EUR"),
            net: minorToNumber(incomeEurMinor - expenseEurMinor, "EUR"),
          },
        },
      });
    }

    const members = await prisma.user.findMany({
      where: { familyId: auth.family.id, archivedAt: null },
      select: MEMBER_SELECT,
      orderBy: { createdAt: "asc" },
    });

    const archived = isOwner(auth)
      ? await prisma.user.findMany({
          where: { familyId: auth.family.id, archivedAt: { not: null } },
          select: { ...MEMBER_SELECT, archivedAt: true },
          orderBy: { archivedAt: "desc" },
        })
      : [];

    return NextResponse.json({ success: true, data: members, archived });
  } catch (error) {
    return serverError("Lỗi tải thành viên", error);
  }
}

/** Thêm thành viên: chỉ chủ nhà. Không tạo được OWNER thứ hai. */
export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const denied = requireOwner(auth);
  if (denied) return denied;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const rawPin = body.pin === undefined || body.pin === null ? "" : String(body.pin).trim();
    const pin = rawPin || null;
    const role = String(body.role ?? "ADULT").toUpperCase();
    const avatar = body.avatar ? String(body.avatar).slice(0, 8) : "👤";
    const color = body.color ? String(body.color).slice(0, 20) : "blue";

    let username = normalizeUsername(String(body.username ?? ""));
    if (!username) username = slugifyUsername(name);

    if (!name || !username) return badRequest("Tên và tên đăng nhập là bắt buộc");
    if (tooLong(name, LIMITS.memberName)) return badRequest("Tên thành viên quá dài");
    if (!isValidUsername(username)) {
      return badRequest("Tên đăng nhập chỉ gồm chữ thường, số và dấu _, dài 2–20 ký tự");
    }
    if (!ASSIGNABLE_ROLES.has(role)) {
      return badRequest("Vai trò không hợp lệ. Chỉ có một chủ nhà duy nhất.");
    }
    if (pin !== null && !PIN_PATTERN.test(pin)) return badRequest("PIN phải là 6–12 chữ số");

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

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: "MEMBER_CREATE",
      targetType: "user",
      targetId: member.id,
      detail: { username: member.username, role: member.role },
    });

    return NextResponse.json({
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
  } catch (error) {
    return serverError("Lỗi tạo thành viên mới", error);
  }
}

/**
 * Cập nhật thành viên.
 * - Chính mình: đổi tên/tên đăng nhập/ảnh; đổi PIN phải nhập PIN hiện tại.
 * - Người khác: chỉ chủ nhà; không đặt PIN hộ (dùng link đặt lại PIN).
 */
export async function PATCH(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const id = String(body.id ?? "");
    if (!id) return badRequest("Thiếu id thành viên");

    // Khôi phục thành viên đã lưu trữ: chủ nhà + PIN hiện tại.
    if (body.restore === true) {
      const denied = requireOwner(auth);
      if (denied) return denied;
      if (!(await verifyCurrentPin(auth, body.pin))) {
        return forbidden("PIN hiện tại không đúng");
      }

      const archivedMember = await prisma.user.findFirst({
        where: { id, familyId: auth.family.id, archivedAt: { not: null } },
      });
      if (!archivedMember) return notFound("Không tìm thấy thành viên đã lưu trữ");

      let resumedScheduled = 0;
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id }, data: { archivedAt: null } });
        const resumed = await tx.scheduledItem.updateMany({
          where: {
            familyId: auth.family.id,
            archivedAt: null,
            active: false,
            OR: [{ payerId: id }, { beneficiaryId: id }],
          },
          data: { active: true },
        });
        resumedScheduled = resumed.count;
      });

      await writeFamilyAudit({
        familyId: auth.family.id,
        actorId: auth.user.id,
        action: "MEMBER_RESTORE",
        targetType: "user",
        targetId: id,
        detail: { resumedScheduled },
      });

      return NextResponse.json({
        success: true,
        message: `Đã khôi phục "${archivedMember.name}"`,
        data: { id, resumedScheduled },
      });
    }

    const member = await prisma.user.findFirst({ where: { id, familyId: auth.family.id, archivedAt: null } });
    if (!member) return notFound("Không tìm thấy thành viên");

    const self = member.id === auth.user.id;
    if (!self) {
      const denied = requireOwner(auth);
      if (denied) return denied;
    }

    const data: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || tooLong(name, LIMITS.memberName)) return badRequest("Tên thành viên không hợp lệ");
      data.name = name;
    }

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

    if (body.avatar !== undefined) data.avatar = String(body.avatar).slice(0, 8);
    if (body.color !== undefined) data.color = String(body.color).slice(0, 20);

    if (body.role !== undefined) {
      if (self) return badRequest("Bạn không thể tự đổi vai trò của mình");
      if (member.role === "OWNER") return badRequest("Không thể đổi vai trò chủ nhà");
      if (!ASSIGNABLE_ROLES.has(String(body.role).toUpperCase())) {
        return badRequest("Vai trò không hợp lệ. Chỉ có một chủ nhà duy nhất.");
      }
      data.role = String(body.role).toUpperCase();
    }

    if (body.pin !== undefined) {
      if (!self) {
        return forbidden("Không đặt PIN hộ người khác. Hãy tạo link đặt lại PIN để họ tự đặt.");
      }
      const pin = String(body.pin).trim();
      if (!PIN_PATTERN.test(pin)) return badRequest("PIN mới phải là 6–12 chữ số");
      if (!(await verifyCurrentPin(auth, body.currentPin))) {
        return forbidden("PIN hiện tại không đúng");
      }
      data.pinHash = hashPin(pin);
    }

    if (Object.keys(data).length === 0) return badRequest("Không có thay đổi nào");

    await prisma.user.update({ where: { id }, data });

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: body.pin !== undefined ? "PIN_CHANGE" : "MEMBER_UPDATE",
      targetType: "user",
      targetId: id,
      detail: { fields: Object.keys(data).filter((key) => key !== "pinHash") },
    });

    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    return serverError("Lỗi cập nhật thành viên", error);
  }
}

/**
 * Lưu trữ (archive) thành viên thay vì xóa cứng. Chỉ chủ nhà + PIN hiện tại.
 * - Giao dịch cũ giữ nguyên, vẫn hiện tên người đã lưu trữ.
 * - Ví vẫn giữ và vẫn tính vào số dư; chỉ mất quyền đăng nhập.
 * - Khoản định kỳ: mặc định tạm dừng; truyền forecast="keep" để vẫn giữ trong dự báo.
 */
export async function DELETE(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();
  const denied = requireOwner(auth);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const id = String(body.id ?? searchParams.get("id") ?? "");
    if (!id) return badRequest("Thiếu id thành viên");
    const keepInForecast = body.forecast === "keep" || searchParams.get("forecast") === "keep";

    if (!(await verifyCurrentPin(auth, body.pin))) {
      return forbidden("PIN hiện tại không đúng");
    }
    if (id === auth.user.id) return badRequest("Bạn không thể tự lưu trữ chính mình");

    const member = await prisma.user.findFirst({ where: { id, familyId: auth.family.id, archivedAt: null } });
    if (!member) return notFound("Không tìm thấy thành viên");
    if (member.role === "OWNER") return badRequest("Không thể lưu trữ chủ nhà");

    const now = new Date();
    let pausedScheduled = 0;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { archivedAt: now } });
      // Thu hồi mọi đường vào cũ của thành viên này.
      await tx.trustedDevice.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.inviteToken.updateMany({
        where: { userId: id, usedAt: null },
        data: { usedAt: now },
      });
      if (!keepInForecast) {
        const paused = await tx.scheduledItem.updateMany({
          where: {
            familyId: auth.family.id,
            archivedAt: null,
            active: true,
            OR: [{ payerId: id }, { beneficiaryId: id }],
          },
          data: { active: false },
        });
        pausedScheduled = paused.count;
      }
    });

    await writeFamilyAudit({
      familyId: auth.family.id,
      actorId: auth.user.id,
      action: "MEMBER_ARCHIVE",
      targetType: "user",
      targetId: id,
      detail: { pausedScheduled, keepInForecast },
    });

    return NextResponse.json({
      success: true,
      message: `Đã lưu trữ "${member.name}"`,
      data: { id, pausedScheduled, keepInForecast },
    });
  } catch (error) {
    return serverError("Lỗi lưu trữ thành viên", error);
  }
}
