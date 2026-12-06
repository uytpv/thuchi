// Tiện ích ngày tháng làm việc hoàn toàn trên chuỗi "YYYY-MM-DD".
// Không dùng Date theo giờ máy để tránh lệch ngày giữa UTC (Vercel) và Helsinki.

export const DEFAULT_TIMEZONE = "Europe/Helsinki";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidISODate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = ISO_DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Ngày hôm nay theo múi giờ của gia đình (mặc định Helsinki). */
export function todayISO(timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

type YMD = { y: number; m: number; d: number };

function parts(iso: string): YMD {
  const m = ISO_DATE_RE.exec(iso);
  if (!m) throw new Error(`Ngày không hợp lệ: ${iso}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

function toISO(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function utc(iso: string): Date {
  const { y, m, d } = parts(iso);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysISO(iso: string, days: number): string {
  const dt = utc(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonthsISO(iso: string, months: number): string {
  const { y, m, d } = parts(iso);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return toISO(target.getUTCFullYear(), target.getUTCMonth() + 1, Math.min(d, lastDay));
}

export function daysBetweenISO(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

/** 1 = Thứ Hai ... 7 = Chủ Nhật */
export function weekdayISO(iso: string): number {
  const day = utc(iso).getUTCDay(); // 0 = CN
  return day === 0 ? 7 : day;
}

export function isWeekendISO(iso: string): boolean {
  return weekdayISO(iso) >= 6;
}

export function startOfWeekISO(iso: string): string {
  return addDaysISO(iso, -(weekdayISO(iso) - 1));
}

export function compareISO(a: string, b: string): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

export function minISO(a: string, b: string): string {
  return a <= b ? a : b;
}

export function maxISO(a: string, b: string): string {
  return a >= b ? a : b;
}

export function formatDDMMYYYY(iso?: string | null): string {
  if (!iso || !isValidISODate(iso)) return "";
  const { y, m, d } = parts(iso);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

export function ddmmyyyyToISO(value: string): string | null {
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(value.trim());
  if (!m) return null;
  const iso = toISO(Number(m[3]), Number(m[2]), Number(m[1]));
  return isValidISODate(iso) ? iso : null;
}

/** Chuỗi ngày hiển thị ngắn kiểu "T2 15/12". */
export function formatShortWeekday(iso: string): string {
  const names = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  return `${names[weekdayISO(iso) - 1]} ${formatDDMMYYYY(iso).slice(0, 5)}`;
}

// ---------------------------------------------------------------------------
// Ngày lễ Phần Lan & ngày làm việc ngân hàng
// ---------------------------------------------------------------------------

/** Chủ nhật Phục sinh (thuật toán Gregory). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toISO(year, month, day);
}

const holidayCache = new Map<number, Set<string>>();

/** Các ngày lễ / ngày ngân hàng đóng cửa ở Phần Lan. */
export function finnishHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const easter = easterSunday(year);
  const set = new Set<string>([
    `${year}-01-01`, // Năm mới
    `${year}-01-06`, // Hiển linh
    addDaysISO(easter, -2), // Thứ Sáu Tuần Thánh
    addDaysISO(easter, 1), // Thứ Hai Phục sinh
    `${year}-05-01`, // Vappu
    addDaysISO(easter, 39), // Lễ Thăng thiên
    `${year}-12-06`, // Quốc khánh
    `${year}-12-24`,
    `${year}-12-25`,
    `${year}-12-26`,
  ]);

  // Juhannuspäivä: thứ Bảy trong khoảng 20-26/6
  for (let d = 20; d <= 26; d++) {
    const iso = toISO(year, 6, d);
    if (weekdayISO(iso) === 6) set.add(iso);
  }
  // Pyhäinpäivä: thứ Bảy trong khoảng 31/10 - 6/11
  for (let offset = 0; offset <= 6; offset++) {
    const iso = addDaysISO(`${year}-10-31`, offset);
    if (weekdayISO(iso) === 6) set.add(iso);
  }

  holidayCache.set(year, set);
  return set;
}

export function isHolidayISO(iso: string): boolean {
  return finnishHolidays(parts(iso).y).has(iso);
}

export function isBankingDayISO(iso: string): boolean {
  return !isWeekendISO(iso) && !isHolidayISO(iso);
}

/** Dời ngày đến hạn sang ngày làm việc kế tiếp nếu rơi vào cuối tuần / lễ. */
export function shiftToBusinessDayISO(iso: string): string {
  let cursor = iso;
  // Tối đa 10 ngày để tránh vòng lặp vô hạn
  for (let i = 0; i < 10 && !isBankingDayISO(cursor); i++) {
    cursor = addDaysISO(cursor, 1);
  }
  return cursor;
}

/** Danh sách ngày trong khoảng [from, to] (bao gồm hai đầu). */
export function eachDayISO(from: string, to: string): string[] {
  const out: string[] = [];
  let cursor = from;
  let guard = 0;
  while (compareISO(cursor, to) <= 0 && guard < 1500) {
    out.push(cursor);
    cursor = addDaysISO(cursor, 1);
    guard++;
  }
  return out;
}

/** Ngày đầu tháng của một ngày bất kỳ. */
export function startOfMonthISO(iso: string): string {
  const { y, m } = parts(iso);
  return toISO(y, m, 1);
}

/** Thứ trong tuần của ngày đầu tháng (1 = T2). */
export function monthGrid(iso: string): string[] {
  const { y, m } = parts(iso);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: lastDay }, (_, i) => toISO(y, m, i + 1));
}
