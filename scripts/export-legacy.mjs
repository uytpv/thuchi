// Xuất toàn bộ dữ liệu từ schema cũ (SQLite) ra JSON để migrate sang schema mới.
// Chạy MỘT LẦN trước khi đổi schema: node scripts/export-legacy.mjs
import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "node:fs";

const prisma = new PrismaClient();

const main = async () => {
  const dump = {
    exportedAt: new Date().toISOString(),
    users: await prisma.user.findMany(),
    accounts: await prisma.account.findMany(),
    categories: await prisma.category.findMany(),
    recurringRules: await prisma.recurringRule.findMany(),
    transactions: await prisma.transaction.findMany(),
    settings: await prisma.setting.findMany(),
  };

  writeFileSync("prisma/legacy-export.json", JSON.stringify(dump, null, 2), "utf8");
  console.log(
    `Đã xuất: ${dump.users.length} users, ${dump.accounts.length} accounts, ${dump.categories.length} categories, ${dump.recurringRules.length} rules, ${dump.transactions.length} transactions`
  );
};

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
