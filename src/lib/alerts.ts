// Sinh cảnh báo dòng tiền cho một gia đình (dùng bởi dashboard và cron).

import { prisma } from "./prisma";
import { loadForecast, type FamilyLike } from "./forecast-service";
import { formatMoney } from "./money";
import { todayISO } from "./dates";

export async function generateAlertsForFamily(family: FamilyLike): Promise<number> {
  const { today, forecast } = await loadForecast(family);
  const recentSince = new Date(Date.now() - 20 * 60 * 60 * 1000); // 20 giờ

  const existing = await prisma.alert.findMany({
    where: { familyId: family.id, createdAt: { gte: recentSince } },
    select: { kind: true, accountId: true, dueDate: true },
  });
  const seen = new Set(existing.map((a) => `${a.kind}|${a.accountId ?? ""}|${a.dueDate ?? ""}`));

  const toCreate: {
    familyId: string;
    kind: string;
    severity: string;
    title: string;
    message: string;
    accountId?: string | null;
    dueDate?: string | null;
  }[] = [];

  for (const account of forecast.accounts) {
    if (account.deficitDate) {
      const key = `DEFICIT|${account.id}|${account.deficitDate}`;
      if (!seen.has(key)) {
        toCreate.push({
          familyId: family.id,
          kind: "DEFICIT",
          severity: "CRITICAL",
          title: `${account.name} sẽ âm tiền`,
          message: `Theo dự báo, ví ${account.name} xuống dưới 0 € vào ${account.deficitDate.split("-").reverse().join("/")}. Số dư thấp nhất ${formatMoney(
            account.minBalanceMinor,
            account.currency
          )}.`,
          accountId: account.id,
          dueDate: account.deficitDate,
        });
      }
      continue;
    }

    if (account.lowDate) {
      const key = `LOW_BALANCE|${account.id}|${account.lowDate}`;
      if (!seen.has(key)) {
        toCreate.push({
          familyId: family.id,
          kind: "LOW_BALANCE",
          severity: "WARNING",
          title: `${account.name} sắp xuống dưới ngưỡng an toàn`,
          message: `Ví ${account.name} sẽ chạm ngưỡng an toàn ${formatMoney(
            account.thresholdMinor,
            account.currency
          )} vào ${account.lowDate.split("-").reverse().join("/")}.`,
          accountId: account.id,
          dueDate: account.lowDate,
        });
      }
    }
  }

  if (toCreate.length > 0) {
    await prisma.alert.createMany({ data: toCreate });
  }

  return toCreate.length;
}

export async function generateAlertsForAllFamilies(): Promise<{ families: number; alerts: number }> {
  const families = await prisma.family.findMany({
    select: { id: true, name: true, timezone: true, eurVndRate: true, warningThresholdMinor: true },
  });

  let alerts = 0;
  for (const family of families) {
    alerts += await generateAlertsForFamily(family);
  }
  return { families: families.length, alerts };
}

export async function loadAlerts(familyId: string, limit = 20) {
  return prisma.alert.findMany({
    where: { familyId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export function todayFor(family: { timezone: string }) {
  return todayISO(family.timezone);
}
