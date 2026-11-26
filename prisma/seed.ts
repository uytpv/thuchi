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

  // 2. Tạo các tài khoản thực tế
  const accountsData = [
    { name: "S-panki - Uy", owner: "UY", currency: "EUR", initialBalance: 1236.30, currentBalance: -504.07, icon: "bank", color: "blue" },
    { name: "S-panki - Huệ", owner: "HUE", currency: "EUR", initialBalance: 774.00, currentBalance: 774.00, icon: "bank", color: "purple" },
    { name: "Holvi - Noah", owner: "QUAN", currency: "EUR", initialBalance: 573.65, currentBalance: 323.10, icon: "building", color: "amber" },
    { name: "ABC - Uy 12688937", owner: "UY", currency: "VND", initialBalance: 4265422, currentBalance: 265422, icon: "credit-card", color: "emerald", accountNumber: "12688937" },
    { name: "ABC - Uy 12808547", owner: "UY", currency: "VND", initialBalance: 503224, currentBalance: 503224, icon: "credit-card", color: "emerald", accountNumber: "12808547" },
    { name: "Tiền mặt", owner: "CHUNG", currency: "EUR", initialBalance: 0, currentBalance: 0, icon: "wallet", color: "gray" },
  ];

  const accountsMap: Record<string, string> = {};
  for (const acc of accountsData) {
    const existing = await prisma.account.findFirst({ where: { name: acc.name } });
    if (!existing) {
      const created = await prisma.account.create({ data: acc });
      accountsMap[acc.name] = created.id;
    } else {
      accountsMap[acc.name] = existing.id;
    }
  }

  // 3. Tạo các danh mục thu / chi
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

  // 4. Tạo các quy tắc định kỳ (Recurring rules)
  const recurringRules = [
    {
      title: "Tiền mặt bằng quán",
      type: "EXPENSE",
      amount: 1275.0,
      currency: "EUR",
      payer: "QUAN",
      beneficiary: "QUAN",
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
      payer: "UY",
      beneficiary: "CHUNG",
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
      payer: "UY",
      beneficiary: "CHUNG",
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
      payer: "QUAN",
      beneficiary: "QUAN",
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
      payer: "UY",
      beneficiary: "CHUNG",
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
      payer: "UY",
      beneficiary: "UY",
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
      payer: "UY",
      beneficiary: "CHUNG",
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

  // 5. Nạp một số giao dịch mẫu từ Google Sheet (thực thu/chi & dự thu/chi)
  const now = new Date();
  const makeDate = (daysOffset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + daysOffset);
    return d;
  };

  const transactionsData = [
    // Đã hoàn thành gần đây
    {
      title: "Wolt (Kỳ trước)",
      type: "INCOME",
      amount: 757.32,
      currency: "EUR",
      amountInEur: 757.32,
      payer: "UY",
      beneficiary: "CHUNG",
      actualDate: makeDate(-5),
      expectedDate: makeDate(-5),
      status: "COMPLETED",
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Doanh thu Wolt"],
      notes: "16/3 đến 31/3",
    },
    {
      title: "Tiền điện nhà Hel",
      type: "EXPENSE",
      amount: 38.62,
      currency: "EUR",
      amountInEur: 38.62,
      payer: "UY",
      beneficiary: "CHUNG",
      actualDate: makeDate(-2),
      expectedDate: makeDate(-2),
      status: "COMPLETED",
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Tiền điện & Tiện ích"],
      notes: "Hóa đơn điện tháng trước",
    },
    {
      title: "Zettle thanh toán tuần quán",
      type: "INCOME",
      amount: 318.73,
      currency: "EUR",
      amountInEur: 318.73,
      payer: "QUAN",
      beneficiary: "QUAN",
      actualDate: makeDate(-3),
      expectedDate: makeDate(-3),
      status: "COMPLETED",
      accountId: accountsMap["Holvi - Noah"],
      categoryId: categoriesMap["Doanh thu Quán (Zettle)"],
      notes: "Doanh thu tuần qua thẻ",
    },

    // Các khoản DỰ THU / DỰ CHI trong 7 ngày tới
    {
      title: "Tiền mặt bằng quán",
      type: "EXPENSE",
      amount: 1275.0,
      currency: "EUR",
      amountInEur: 1275.0,
      payer: "QUAN",
      beneficiary: "QUAN",
      expectedDate: makeDate(3), // 3 ngày nữa tới hạn!
      status: "PLANNED",
      accountId: accountsMap["Holvi - Noah"],
      categoryId: categoriesMap["Tiền nhà & Mặt bằng"],
      notes: "Tiền thuê mặt bằng quán kèm trả góp",
    },
    {
      title: "Zettle kỳ tới",
      type: "INCOME",
      amount: 350.0,
      currency: "EUR",
      amountInEur: 350.0,
      payer: "QUAN",
      beneficiary: "QUAN",
      expectedDate: makeDate(5),
      status: "PLANNED",
      accountId: accountsMap["Holvi - Noah"],
      categoryId: categoriesMap["Doanh thu Quán (Zettle)"],
      notes: "Dự thu Zettle tuần này",
    },

    // Các khoản trong 15 ngày tới
    {
      title: "Bảo hiểm xe IF",
      type: "EXPENSE",
      amount: 175.07,
      currency: "EUR",
      amountInEur: 175.07,
      payer: "UY",
      beneficiary: "CHUNG",
      expectedDate: makeDate(10), // 10 ngày nữa tới hạn
      status: "PLANNED",
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Bảo hiểm & Phương tiện"],
      iban: "FI12 2057 3800 0056 31",
      payeeName: "If Vakuutus",
      viite: "1 30107 28199 41280",
      virtualBarcode: "412205738000056310001750700000001301072819941280250410",
      notes: "Kỳ thanh toán bảo hiểm xe",
    },
    {
      title: "Wolt (Kỳ giữa tháng)",
      type: "INCOME",
      amount: 600.0,
      currency: "EUR",
      amountInEur: 600.0,
      payer: "UY",
      beneficiary: "CHUNG",
      expectedDate: makeDate(12),
      status: "PLANNED",
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Doanh thu Wolt"],
      notes: "Dự thu Wolt",
    },

    // Các khoản trong 30 ngày tới
    {
      title: "Tiền nhà Hel",
      type: "EXPENSE",
      amount: 1029.0,
      currency: "EUR",
      amountInEur: 1029.0,
      payer: "UY",
      beneficiary: "CHUNG",
      expectedDate: makeDate(20),
      status: "PLANNED",
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Tiền nhà & Mặt bằng"],
      notes: "Tiền thuê nhà tháng tới",
    },
    {
      title: "Lương Keila tháng",
      type: "INCOME",
      amount: 1942.5,
      currency: "EUR",
      amountInEur: 1942.5,
      payer: "UY",
      beneficiary: "UY",
      expectedDate: makeDate(24),
      status: "PLANNED",
      accountId: accountsMap["S-panki - Uy"],
      categoryId: categoriesMap["Lương & Thù lao"],
      notes: "Lương nhận tháng",
    },
  ];

  for (const t of transactionsData) {
    const existing = await prisma.transaction.findFirst({ where: { title: t.title, expectedDate: t.expectedDate } });
    if (!existing) {
      await prisma.transaction.create({ data: t });
    }
  }

  console.log("✅ Seed dữ liệu thành công!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
