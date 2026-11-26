import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Bắt đầu nạp dữ liệu mẫu từ Google Sheet...");

  // 1. Cài đặt hệ thống
  await prisma.setting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      eurVndRate: 27000,
      warningThreshold: 200,
    },
  });

  // 2. Tạo các thành viên gia đình ban đầu (Uy, Huệ, Quán Noah)
  const usersData = [
    { username: "uy", name: "Anh Uy", role: "PARENT", pin: "1234", avatar: "👨", color: "blue" },
    { username: "hue", name: "Chị Huệ", role: "PARENT", pin: "1234", avatar: "👩", color: "purple" },
    { username: "quan", name: "Quán Noah", role: "BUSINESS", pin: "1234", avatar: "🏪", color: "amber" },
  ];

  for (const u of usersData) {
    await prisma.user.upsert({
      where: { username: u.username },
      update: { name: u.name, role: u.role, avatar: u.avatar, color: u.color },
      create: u,
    });
  }

  // 3. Tạo các tài khoản thực tế
  const accountsData = [
    { name: "S-panki - Uy", owner: "uy", currency: "EUR", initialBalance: 1236.30, currentBalance: -504.07, icon: "bank", color: "blue" },
    { name: "S-panki - Huệ", owner: "hue", currency: "EUR", initialBalance: 774.00, currentBalance: 774.00, icon: "bank", color: "purple" },
    { name: "Holvi - Noah", owner: "quan", currency: "EUR", initialBalance: 573.65, currentBalance: 323.10, icon: "building", color: "amber" },
    { name: "ABC - Uy 12688937", owner: "uy", currency: "VND", initialBalance: 4265422, currentBalance: 265422, icon: "credit-card", color: "emerald", accountNumber: "12688937" },
    { name: "ABC - Uy 12808547", owner: "uy", currency: "VND", initialBalance: 503224, currentBalance: 503224, icon: "credit-card", color: "emerald", accountNumber: "12808547" },
    { name: "Tiền mặt", owner: "chung", currency: "EUR", initialBalance: 0, currentBalance: 0, icon: "wallet", color: "gray" },
  ];

  const accountsMap: Record<string, string> = {};
  for (const acc of accountsData) {
    const existing = await prisma.account.findFirst({ where: { name: acc.name } });
    if (!existing) {
      const created = await prisma.account.create({ data: acc });
      accountsMap[acc.name] = created.id;
    } else {
      await prisma.account.update({
        where: { id: existing.id },
        data: { owner: acc.owner },
      });
      accountsMap[acc.name] = existing.id;
    }
  }

  // 4. Tạo các danh mục thu / chi
  const categoriesData = [
    { name: "Lương & Thù lao", type: "INCOME", icon: "briefcase", color: "green" },
    { name: "Doanh thu Wolt", type: "INCOME", icon: "truck", color: "cyan" },
    { name: "Doanh thu Quán (Zettle)", type: "INCOME", icon: "store", color: "amber" },
    { name: "Thu nhập khác", type: "INCOME", icon: "coins", color: "blue" },
    { name: "Tiền nhà & Mặt bằng", type: "EXPENSE", icon: "home", color: "red" },
    { name: "Tiền điện & Tiện ích", type: "EXPENSE", icon: "zap", color: "yellow" },
    { name: "Bảo hiểm & Phương tiện", type: "EXPENSE", icon: "car", color: "orange" },
    { name: "Trả góp & Nợ", type: "EXPENSE", icon: "credit-card", color: "rose" },
    { name: "Sinh hoạt & Ăn uống", type: "EXPENSE", icon: "shopping-cart", color: "indigo" },
  ];

  const categoriesMap: Record<string, string> = {};
  for (const cat of categoriesData) {
    const existing = await prisma.category.findFirst({ where: { name: cat.name, type: cat.type } });
    if (!existing) {
      const created = await prisma.category.create({ data: cat });
      categoriesMap[cat.name] = created.id;
    } else {
      categoriesMap[cat.name] = existing.id;
    }
  }

  // 5. Cập nhật các quy tắc định kỳ
  const recurringRules = [
    {
      title: "Tiền mặt bằng quán",
      type: "EXPENSE",
      amount: 1275.0,
      currency: "EUR",
      payer: "quan",
      beneficiary: "quan",
      frequency: "MONTHLY",
      dueDay: 5,
      accountId: accountsMap["Holvi - Noah"],
      categoryId: categoriesMap["Tiền nhà & Mặt bằng"],
      notes: "Thêm 425€ mỗi tháng (T2-T5) trả góp nợ 2 tháng T12 và T1",
    },
    {
      title: "Tiền nhà Hel",
      type: "EXPENSE",
      amount: 1029.0,
      currency: "EUR",
      payer: "uy",
      beneficiary: "chung",
      frequency: "MONTHLY",
      dueDay: 20,
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Tiền nhà & Mặt bằng"],
      notes: "Tiền thuê nhà ở Helsinki",
    },
    {
      title: "Tiền điện nhà Hel",
      type: "EXPENSE",
      amount: 38.62,
      currency: "EUR",
      payer: "uy",
      beneficiary: "chung",
      frequency: "MONTHLY",
      dueDay: 24,
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Tiền điện & Tiện ích"],
      notes: "Tiền điện sinh hoạt gia đình",
    },
    {
      title: "Tiền điện quán",
      type: "EXPENSE",
      amount: 39.0,
      currency: "EUR",
      payer: "quan",
      beneficiary: "quan",
      frequency: "MONTHLY",
      dueDay: 21,
      accountId: accountsMap["Holvi - Noah"],
      categoryId: categoriesMap["Tiền điện & Tiện ích"],
      notes: "Điện kinh doanh quán",
    },
    {
      title: "Bảo hiểm xe IF",
      type: "EXPENSE",
      amount: 175.07,
      currency: "EUR",
      payer: "uy",
      beneficiary: "chung",
      frequency: "MONTHLY",
      dueDay: 16,
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Bảo hiểm & Phương tiện"],
      iban: "FI12 2057 3800 0056 31",
      payeeName: "If Vakuutus",
      viite: "1 30107 28199 41280",
      virtualBarcode: "412205738000056310001750700000001301072819941280250410",
      notes: "Bảo hiểm xe kỳ 2",
    },
    {
      title: "Lương Keila",
      type: "INCOME",
      amount: 1942.5,
      currency: "EUR",
      payer: "uy",
      beneficiary: "uy",
      frequency: "MONTHLY",
      dueDay: 26,
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Lương & Thù lao"],
      notes: "Lương 12.95€/h * 7.5h/ngày * 5 ngày/tuần",
    },
    {
      title: "Thù lao Wolt",
      type: "INCOME",
      amount: 650.0,
      currency: "EUR",
      payer: "uy",
      beneficiary: "chung",
      frequency: "MONTHLY",
      dueDay: 10,
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Doanh thu Wolt"],
      notes: "Thù lao giao hàng Wolt kỳ giữa tháng",
    },
  ];

  for (const r of recurringRules) {
    const existing = await prisma.recurringRule.findFirst({ where: { title: r.title } });
    if (!existing) {
      await prisma.recurringRule.create({ data: r });
    }
  }

  console.log("✅ Seed dữ liệu và thành viên thành công!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
