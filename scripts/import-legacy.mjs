// Nhập dữ liệu đã xuất từ schema cũ (prisma/legacy-export.json) vào schema mới.
// Chạy sau khi đã migrate database: node scripts/import-legacy.mjs
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { randomBytes, scryptSync, randomInt } from "node:crypto";

const prisma = new PrismaClient();

const hashPin = (pin) => {
  const salt = randomBytes(16);
  const hash = scryptSync(pin, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
};

const minor = (value, currency) => Math.round(Number(value) * 10 ** (currency === "VND" ? 0 : 2));
const isoDate = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const inviteCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
};

const main = async () => {
  const dump = JSON.parse(readFileSync("prisma/legacy-export.json", "utf8"));

  const existing = await prisma.family.findFirst({ where: { name: "Nhà Uy" } });
  if (existing) {
    console.log("Gia đình đã tồn tại, bỏ qua import.");
    return;
  }

  const family = await prisma.family.create({
    data: {
      name: "Nhà Uy",
      inviteCode: inviteCode(),
      currency: "EUR",
      eurVndRate: dump.settings?.[0]?.eurVndRate ?? 27000,
      warningThresholdMinor: minor(dump.settings?.[0]?.warningThreshold ?? 200, "EUR"),
    },
  });

  // Users
  const userMap = new Map();
  let ownerSet = false;
  for (const u of dump.users) {
    const isOwner = !ownerSet && u.username === "uy";
    if (isOwner) ownerSet = true;
    const created = await prisma.user.create({
      data: {
        familyId: family.id,
        username: u.username,
        name: u.name,
        role: isOwner ? "OWNER" : u.role === "BUSINESS" ? "BUSINESS" : "ADULT",
        pinHash: hashPin(u.pin || "1234"),
        avatar: u.avatar,
        color: u.color,
      },
    });
    userMap.set(u.username.toLowerCase(), created.id);
  }

  // Categories
  const categoryMap = new Map();
  for (const c of dump.categories) {
    const created = await prisma.category.create({
      data: {
        familyId: family.id,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
      },
    });
    categoryMap.set(c.id, created.id);
  }

  // Accounts: giữ đúng số dư hiển thị cũ bằng cách suy ra initialBalance
  const accountMap = new Map();
  for (const a of dump.accounts) {
    const currency = a.currency || "EUR";
    const targetCurrent = minor(a.currentBalance ?? a.initialBalance ?? 0, currency);
    // Tổng ảnh hưởng của giao dịch COMPLETED cũ thuộc ví này
    const completed = dump.transactions.filter(
      (t) => t.status === "COMPLETED" && t.accountId === a.id
    );
    let delta = 0;
    for (const t of completed) {
      const amount = minor(t.amount, t.currency || currency);
      delta += t.type === "INCOME" ? amount : -amount;
    }
    const created = await prisma.account.create({
      data: {
        familyId: family.id,
        name: a.name,
        ownerId: userMap.get((a.owner || "").toLowerCase()) ?? null,
        currency,
        initialBalanceMinor: targetCurrent - delta,
        icon: a.icon,
        accountNumber: a.accountNumber,
        color: a.color,
      },
    });
    accountMap.set(a.id, created.id);
  }

  // Recurring rules -> ScheduledItem
  const ruleMap = new Map();
  for (const r of dump.recurringRules) {
    let recurrence = "MONTHLY";
    let daysOfMonth = r.dueDay ? [r.dueDay] : [];
    let dayOfWeek = null;

    if (r.frequency === "WEEKLY") {
      recurrence = "WEEKLY";
      daysOfMonth = [];
      dayOfWeek = new Date(r.startDate || Date.now()).getUTCDay() || 7;
    } else if (r.frequency === "TWICE_MONTHLY") {
      recurrence = "MULTI_DAY_MONTHLY";
      daysOfMonth = [r.dueDay, r.secondDueDay].filter(Boolean);
    } else if (r.frequency === "ONE_TIME") {
      recurrence = "NONE";
      daysOfMonth = [];
    }

    const created = await prisma.scheduledItem.create({
      data: {
        familyId: family.id,
        title: r.title,
        type: r.type,
        amountMinor: minor(r.amount, r.currency || "EUR"),
        amountMode: "FIXED",
        currency: r.currency || "EUR",
        accountId: accountMap.get(r.accountId) ?? null,
        payerId: userMap.get((r.payer || "").toLowerCase()) ?? null,
        beneficiaryId: userMap.get((r.beneficiary || "").toLowerCase()) ?? null,
        recurrence,
        daysOfMonth,
        dayOfWeek,
        startDate: isoDate(r.startDate) ?? new Date().toISOString().slice(0, 10),
        endType: r.endDate ? "UNTIL_DATE" : "NEVER",
        endDate: isoDate(r.endDate),
        categoryId: categoryMap.get(r.categoryId) ?? null,
        notes: r.notes,
        iban: r.iban,
        viite: r.viite,
        virtualBarcode: r.virtualBarcode,
        payeeName: r.payeeName,
        active: r.active,
      },
    });
    ruleMap.set(r.id, created.id);
  }

  // Transactions
  let inserted = 0;
  for (const t of dump.transactions) {
    const currency = t.currency || "EUR";
    const amountMinor = minor(t.amount, currency);
    const rate = family.eurVndRate;
    const amountEurMinor = currency === "VND" ? Math.round((amountMinor * 100) / rate) : amountMinor;

    await prisma.transaction.create({
      data: {
        familyId: family.id,
        title: t.title,
        type: t.type,
        amountMinor,
        currency,
        fxToEur: currency === "VND" ? 100 / rate : 1,
        amountEurMinor,
        accountId: accountMap.get(t.accountId) ?? null,
        toAccountId: accountMap.get(t.toAccountId) ?? null,
        payerId: userMap.get((t.payer || "").toLowerCase()) ?? null,
        beneficiaryId: userMap.get((t.beneficiary || "").toLowerCase()) ?? null,
        expectedDate: isoDate(t.expectedDate),
        actualDate: isoDate(t.actualDate),
        status: t.status,
        scheduledItemId: ruleMap.get(t.recurringRuleId) ?? null,
        occurrenceDate: isoDate(t.expectedDate),
        categoryId: categoryMap.get(t.categoryId) ?? null,
        notes: t.notes,
        iban: t.iban,
        viite: t.viite,
        virtualBarcode: t.virtualBarcode,
        payeeName: t.payeeName,
      },
    });
    inserted++;
  }

  console.log(
    `Đã nhập nhà "${family.name}" — mã mời: ${family.inviteCode}, ${userMap.size} người, ${accountMap.size} ví, ${inserted} giao dịch.`
  );
  console.log("PIN mặc định của các thành viên cũ là 1234 — hãy đổi ngay trong ứng dụng.");
};

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
