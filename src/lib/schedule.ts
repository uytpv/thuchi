// Sinh các "kỳ" (occurrence) cho khoản định kỳ / trả góp.
// Làm việc trên chuỗi ngày "YYYY-MM-DD" để tránh lỗi múi giờ.

import {
  addDaysISO,
  compareISO,
  daysBetweenISO,
  isValidISODate,
  shiftToBusinessDayISO,
  todayISO,
  weekdayISO,
} from "./dates";
import { formatDDMMYYYY } from "./dates";

export type Recurrence =
  | "NONE"
  | "WEEKLY"
  | "BIWEEKLY"
  | "MONTHLY"
  | "MULTI_DAY_MONTHLY"
  | "QUARTERLY"
  | "YEARLY";

export const RECURRENCES: Recurrence[] = [
  "NONE",
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
  "MULTI_DAY_MONTHLY",
  "QUARTERLY",
  "YEARLY",
];

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  NONE: "Một lần",
  WEEKLY: "Hàng tuần",
  BIWEEKLY: "2 tuần một lần",
  MONTHLY: "Hàng tháng",
  MULTI_DAY_MONTHLY: "Nhiều ngày trong tháng",
  QUARTERLY: "Hàng quý",
  YEARLY: "Hàng năm",
};

export type EndType = "NEVER" | "COUNT" | "UNTIL_DATE";

export type OccurrenceRule = {
  recurrence: string;
  startDate: string;
  dayOfWeek?: number | null;
  daysOfMonth?: number[];
  monthOfYear?: number | null;
  endType?: string | null;
  endCount?: number | null;
  endDate?: string | null;
  skipDates?: string[];
  shiftToBusinessDay?: boolean;
};

/** Tối đa số kỳ sinh ra trong một lần gọi, để tránh treo server. */
const MAX_OCCURRENCES = 400;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parse(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

function isoOf(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Sinh danh sách ngày đến hạn (chưa dời ngày lễ) từ startDate tới `to`.
 * `endCount` được đếm từ kỳ đầu tiên, không phải từ `from`.
 */
function rawDates(rule: OccurrenceRule, to: string): string[] {
  if (!isValidISODate(rule.startDate)) return [];
  const start = rule.startDate;
  const recurrence = (rule.recurrence || "NONE") as Recurrence;
  const out: string[] = [];
  const endDate = rule.endDate && isValidISODate(rule.endDate) ? rule.endDate : null;
  const limitCount = rule.endType === "COUNT" && rule.endCount ? Math.max(1, Math.min(rule.endCount, MAX_OCCURRENCES)) : null;

  const push = (iso: string): boolean => {
    if (compareISO(iso, start) < 0) return true;
    if (endDate && compareISO(iso, endDate) > 0) return false;
    if (limitCount !== null && out.length >= limitCount) return false;
    out.push(iso);
    return out.length < MAX_OCCURRENCES;
  };

  if (recurrence === "NONE") {
    push(start);
    return out;
  }

  if (recurrence === "WEEKLY" || recurrence === "BIWEEKLY") {
    const step = recurrence === "WEEKLY" ? 7 : 14;
    const targetDow = rule.dayOfWeek && rule.dayOfWeek >= 1 && rule.dayOfWeek <= 7 ? rule.dayOfWeek : weekdayISO(start);
    // Dịch về đúng thứ trong tuần của kỳ đầu tiên
    let first = start;
    const delta = targetDow - weekdayISO(first);
    first = addDaysISO(first, delta < 0 ? delta + 7 : delta);
    // Nếu kỳ đầu sau endDate thì dừng
    if (endDate && compareISO(first, endDate) > 0) return out;
    for (let cursor = first; compareISO(cursor, to) <= 0; cursor = addDaysISO(cursor, step)) {
      if (!push(cursor)) break;
    }
    return out;
  }

  // Nhóm theo tháng
  const { y: startY, m: startM, d: startD } = parse(start);
  const rawDays =
    rule.daysOfMonth && rule.daysOfMonth.length > 0
      ? Array.from(new Set(rule.daysOfMonth.map((n) => Math.min(Math.max(Math.floor(n), 1), 31)))).sort((a, b) => a - b)
      : [startD];

  const monthStep = recurrence === "QUARTERLY" ? 3 : 1;
  const startIndex = startY * 12 + (startM - 1);
  const toParts = parse(to);
  const toIndex = toParts.y * 12 + (toParts.m - 1);
  const maxIndex = Math.min(toIndex, startIndex + 12 * 40);

  for (let index = startIndex; index <= maxIndex; index += monthStep) {
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;

    if (recurrence === "YEARLY") {
      const wantedMonth = rule.monthOfYear ?? startM;
      if (month !== wantedMonth) continue;
    }

    const lastDay = daysInMonth(year, month);
    for (const day of rawDays) {
      const iso = isoOf(year, month, Math.min(day, lastDay));
      if (!push(iso)) return out;
    }
  }

  return out;
}

export type Occurrence = {
  /** Ngày gốc theo lịch (dùng để đối chiếu override / skip). */
  baseDate: string;
  /** Ngày thực tế sẽ trừ tiền (đã dời cuối tuần/lễ nếu bật). */
  date: string;
  shifted: boolean;
};

/** Sinh các kỳ trong khoảng [from, to], đã áp dụng skipDates và dời ngày lễ. */
export function generateOccurrences(rule: OccurrenceRule, from: string, to: string): Occurrence[] {
  const skip = new Set((rule.skipDates ?? []).filter(isValidISODate));
  const dates = rawDates(rule, to);
  const result: Occurrence[] = [];

  for (const baseDate of dates) {
    if (skip.has(baseDate)) continue;
    const shiftedDate = rule.shiftToBusinessDay ? shiftToBusinessDayISO(baseDate) : baseDate;
    if (compareISO(baseDate, from) < 0 && compareISO(shiftedDate, from) < 0) continue;
    if (compareISO(baseDate, to) > 0 && compareISO(shiftedDate, to) > 0) continue;
    result.push({ baseDate, date: shiftedDate, shifted: shiftedDate !== baseDate });
  }

  return result;
}

/** Kỳ kế tiếp sau một ngày (dùng cho "sắp tới"). */
export function nextOccurrence(rule: OccurrenceRule, afterISO: string): Occurrence | null {
  const horizon = addDaysISO(afterISO, 366 * 2);
  const list = generateOccurrences(rule, addDaysISO(afterISO, 1), horizon);
  return list[0] ?? null;
}

// ---------------------------------------------------------------------------
// Tương thích với UI cũ
// ---------------------------------------------------------------------------

export function getLocalTodayISO(): string {
  return todayISO();
}

export function formatDateDDMMYYYY(dateInput: Date | string | undefined | null): string {
  if (!dateInput) return "";
  if (typeof dateInput === "string") {
    const iso = dateInput.slice(0, 10);
    return isValidISODate(iso) ? formatDDMMYYYY(iso) : "";
  }
  if (Number.isNaN(dateInput.getTime())) return "";
  return formatDDMMYYYY(
    `${dateInput.getUTCFullYear()}-${String(dateInput.getUTCMonth() + 1).padStart(2, "0")}-${String(
      dateInput.getUTCDate()
    ).padStart(2, "0")}`
  );
}

export function isoToDDMMYYYY(iso: string): string {
  return isValidISODate(iso) ? formatDDMMYYYY(iso) : "";
}

export function ddmmyyyyToISO(val: string): string | null {
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(val.trim());
  if (!m) return null;
  const iso = `${m[3]}-${String(Number(m[2])).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
  return isValidISODate(iso) ? iso : null;
}

export type RepeatMode = "FIXED_DAY_MONTHLY" | "MULTI_DAYS_MONTHLY" | "BY_COUNT";
export type RepeatIntervalUnit = "MONTH" | "WEEK" | "BIWEEKLY";

export interface RepeatConfig {
  mode: RepeatMode;
  fixedDay?: number;
  selectedDays?: number[];
  repeatCount: number;
  intervalUnit?: RepeatIntervalUnit;
}

/**
 * Khoảng ngày đủ rộng để sinh `count` kỳ theo chu kỳ.
 * Trước đây preview dùng cố định 4 năm nên trả góp 60 kỳ tháng chỉ ra 49 kỳ.
 */
export function horizonDaysForCount(recurrence: string, count: number): number {
  const safeCount = Math.max(1, Math.floor(count));
  switch (recurrence) {
    case "WEEKLY":
      return safeCount * 7 + 7;
    case "BIWEEKLY":
      return safeCount * 14 + 14;
    case "QUARTERLY":
      return safeCount * 95 + 31;
    case "YEARLY":
      return safeCount * 367 + 31;
    default:
      // MONTHLY / MULTI_DAY_MONTHLY: ít nhất 1 kỳ/tháng nên 32 ngày/kỳ là đủ dư.
      return safeCount * 32 + 31;
  }
}

/** Xem trước ngày các kỳ cho UI (trả về Date để tương thích component cũ). */
export function generateInstallmentDates(startDateStr: string, config: RepeatConfig): Date[] {
  const start = startDateStr ? startDateStr.slice(0, 10) : todayISO();
  if (!isValidISODate(start)) return [];

  const count = Math.min(Math.max(Math.floor(config.repeatCount || 1), 1), 120);
  const recurrence: Recurrence =
    config.mode === "MULTI_DAYS_MONTHLY"
      ? "MULTI_DAY_MONTHLY"
      : config.intervalUnit === "WEEK"
      ? "WEEKLY"
      : config.intervalUnit === "BIWEEKLY"
      ? "BIWEEKLY"
      : "MONTHLY";

  const dates = generateOccurrences(
    {
      recurrence,
      startDate: start,
      daysOfMonth: config.mode === "MULTI_DAYS_MONTHLY" ? config.selectedDays : config.fixedDay ? [config.fixedDay] : undefined,
      endType: "COUNT",
      endCount: count,
      shiftToBusinessDay: false,
    },
    start,
    addDaysISO(start, horizonDaysForCount(recurrence, count))
  )
    .slice(0, count)
    .map((o) => o.date);

  return dates.map((iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  });
}

/** Số ngày còn lại tới kỳ tiếp theo. */
export function daysUntil(iso: string, from: string = todayISO()): number {
  return daysBetweenISO(from, iso);
}
