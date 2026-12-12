// Dữ liệu mẫu để thử nghiệm giao diện & engine dự báo.
// Không dùng cho dữ liệu thật — dữ liệu thật được nhập bằng scripts/import-legacy.mjs
// hoặc tạo nhà mới ngay trong ứng dụng.

import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

const hashPin = (pin: string) => {
  const salt = randomBytes(16);
  const hash = scryptSync(pin, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
};

const today = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysFromNow = (n: number) => {
  const d = new Date(today);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

async function main() {
  // Không bao giờ chạy seed trên production đang có dữ liệu thật.
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "1") {
    console.error(
      "Từ chối chạy seed ở production. Đặt ALLOW_PROD_SEED=1 chỉ khi bạn thật sự muốn tạo nhà demo."
    );
    process.exit(1);
  }

  const existing = await prisma.family.findFirst({ where: { name: "Gia đình Demo" } });
  if (existing) {
    console.log("Dữ liệu demo đã tồn tại:", existing.inviteCode);
    return;
  }

  const family = await prisma.family.create({
    data: {
      name: "Gia đình Demo",
      inviteCode: "DEMO2026",
      eurVndRate: 27000,
      warningThresholdMinor: 20000,
      users: {
        create: [
          { username: "an", name: "Anh An", role: "OWNER", pinHash: hashPin("1234"), avatar: "👨", color: "blue" },
          { username: "binh", name: "Chị Bình", role: "ADULT", pinHash: hashPin("1234"), avatar: "👩", color: "purple" },
        ],
      },
      categories: {
        create: [
          { name: "Lương", type: "INCOME", icon: "briefcase", color: "green" },
          { name: "Thu nhập khác", type: "INCOME", icon: "coins", color: "blue" },
          { name: "Tiền nhà", type: "EXPENSE", icon: "home", color: "red" },
          { name: "Tiền điện", type: "EXPENSE", icon: "zap", color: "yellow" },
          { name: "Sinh hoạt", type: "EXPENSE", icon: "shopping-cart", color: "indigo" },
          { name: "Trả góp", type: "EXPENSE", icon: "credit-card", color: "rose" },
        ],
      },
    },
    include: { users: true, categories: true },
  });

  const [an, binh] = family.users;
  const cat = (name: string) => family.categories.find((c) => c.name === name)!.id;

  const account = await prisma.account.create({
    data: {
      familyId: family.id,
      name: "S-Pankki",
      ownerId: an.id,
      currency: "EUR",
      initialBalanceMinor: 250000,
      icon: "bank",
      color: "blue",
    },
  });

  await prisma.scheduledItem.createMany({
    data: [
      {
        familyId: family.id,
        title: "Tiền nhà",
        type: "EXPENSE",
        amountMinor: 101400,
        currency: "EUR",
        accountId: account.id,
        payerId: an.id,
        beneficiaryId: binh.id,
        recurrence: "MONTHLY",
        daysOfMonth: [2],
        startDate: daysFromNow(-60),
        categoryId: cat("Tiền nhà"),
        shiftToBusinessDay: true,
      },
      {
        familyId: family.id,
        title: "Tiền điện (ước tính)",
        type: "EXPENSE",
        amountMinor: 8000,
        amountMode: "ESTIMATED",
        currency: "EUR",
        accountId: account.id,
        payerId: an.id,
        recurrence: "MONTHLY",
        daysOfMonth: [15],
        startDate: daysFromNow(-60),
        categoryId: cat("Tiền điện"),
        shiftToBusinessDay: true,
      },
      {
        familyId: family.id,
        title: "Lương",
        type: "INCOME",
        amountMinor: 280000,
        currency: "EUR",
        accountId: account.id,
        payerId: an.id,
        recurrence: "MONTHLY",
        daysOfMonth: [25],
        startDate: daysFromNow(-60),
        categoryId: cat("Lương"),
        shiftToBusinessDay: false,
      },
      {
        familyId: family.id,
        title: "Trả góp vé máy bay",
        type: "EXPENSE",
        amountMinor: 11091,
        currency: "EUR",
        accountId: account.id,
        payerId: an.id,
        recurrence: "MONTHLY",
        daysOfMonth: [27],
        startDate: daysFromNow(-30),
        endType: "COUNT",
        endCount: 7,
        categoryId: cat("Trả góp"),
        shiftToBusinessDay: true,
      },
    ],
  });

  console.log("Đã tạo dữ liệu demo. Đăng nhập: mã nhà DEMO2026, user an / binh, PIN 1234.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
