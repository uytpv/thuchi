import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, serverError, unauthorized } from "@/lib/api";
import { getBalances } from "@/lib/balances";
import { fxToEur, parseAmountToMinor } from "@/lib/money";
import { scheduledInclude, scheduledToDTO } from "@/lib/dto";
import { todayISO } from "@/lib/dates";
import { mapFrequencyToRecurrence } from "@/lib/recurrence";

async function resolveUsers(familyId: string, usernames: (string | undefined | null)[]) {
  const clean = Array.from(new Set(usernames.filter(Boolean).map((u) => String(u).toLowerCase())));
  if (clean.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { familyId, username: { in: clean } },
    select: { id: true, username: true },
  });
  return new Map(users.map((u) => [u.username, u.id]));
}

export async function GET() {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  const items = await prisma.scheduledItem.findMany({
    where: { familyId: auth.family.id, archivedAt: null },
    include: scheduledInclude,
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
  });

  const balances = await getBalances(auth.family.id, auth.family.eurVndRate);
  const balanceByAccount = new Map(Array.from(balances.values()).map((b) => [b.account.id, b.balanceMinor]));

  return NextResponse.json({
    success: true,
    data: items.map((item) => scheduledToDTO(item, balanceByAccount)),
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    const type = ["INCOME", "EXPENSE", "TRANSFER"].includes(body.type) ? body.type : "EXPENSE";
    const currency = body.currency === "VND" ? "VND" : "EUR";
    const amountMinor = parseAmountToMinor(body.amount, currency);
    const startDate = body.startDate ? String(body.startDate).slice(0, 10) : todayISO(auth.family.timezone);

    if (!title) return badRequest("Tiêu đề là bắt buộc");
    if (amountMinor === null || amountMinor <= 0) return badRequest("Số tiền không hợp lệ");

    const userIds = await resolveUsers(auth.family.id, [body.payer, body.beneficiary]);
    const payerId = userIds.get(String(body.payer ?? auth.user.username).toLowerCase()) ?? auth.user.id;
    const beneficiaryId = userIds.get(String(body.beneficiary ?? "").toLowerCase()) ?? null;

    const mapped = mapFrequencyToRecurrence(body);
    const endCount = body.endCount ? Math.min(Math.max(Number(body.endCount), 1), 400) : null;
    const endDate = body.endDate ? String(body.endDate).slice(0, 10) : null;
    const endType = endCount ? "COUNT" : endDate ? "UNTIL_DATE" : "NEVER";

    const item = await prisma.scheduledItem.create({
      data: {
        familyId: auth.family.id,
        title,
        type,
        amountMinor,
        amountMode: body.amountMode === "ESTIMATED" || body.amountMode === "LEARNED" ? body.amountMode : "FIXED",
        currency,
        fxToEur: fxToEur(currency, auth.family.eurVndRate),
        accountId: body.accountId ? String(body.accountId) : null,
        toAccountId: body.toAccountId ? String(body.toAccountId) : null,
        payerId,
        beneficiaryId,
        recurrence: mapped.recurrence,
        daysOfMonth: mapped.daysOfMonth,
        dayOfWeek: mapped.dayOfWeek,
        monthOfYear: body.monthOfYear ? Number(body.monthOfYear) : null,
        startDate,
        endType,
        endCount,
        endDate,
        shiftToBusinessDay: body.shiftToBusinessDay !== false,
        skipDates: Array.isArray(body.skipDates) ? body.skipDates.map((d: string) => String(d).slice(0, 10)) : [],
        categoryId: body.categoryId ? String(body.categoryId) : null,
        notes: body.notes ? String(body.notes) : null,
        iban: body.iban ? String(body.iban) : null,
        viite: body.viite ? String(body.viite) : null,
        virtualBarcode: body.virtualBarcode ? String(body.virtualBarcode) : null,
        payeeName: body.payeeName ? String(body.payeeName) : null,
      },
      include: scheduledInclude,
    });

    return NextResponse.json({ success: true, data: scheduledToDTO(item) });
  } catch (error) {
    return serverError("Lỗi tạo khoản định kỳ", error);
  }
}
