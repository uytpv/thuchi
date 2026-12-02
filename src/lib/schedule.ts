export type RepeatMode = "FIXED_DAY_MONTHLY" | "MULTI_DAYS_MONTHLY" | "BY_COUNT";
export type RepeatIntervalUnit = "MONTH" | "WEEK" | "BIWEEKLY";

export function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateDDMMYYYY(dateInput: Date | string | undefined | null): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function isoToDDMMYYYY(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function ddmmyyyyToISO(val: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(val.trim());
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const test = new Date(year, month - 1, day, 12, 0, 0);
  if (test.getFullYear() !== year || test.getMonth() !== month - 1 || test.getDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export interface RepeatConfig {
  mode: RepeatMode;
  fixedDay?: number;
  selectedDays?: number[];
  repeatCount: number;
  intervalUnit?: RepeatIntervalUnit;
}

/**
 * Sinh danh sách ngày đến hạn cho các khoản lặp lại / trả góp nhiều kỳ.
 * Trả về đúng `repeatCount` ngày (giới hạn 1..120) tính từ `startDateStr` trở đi.
 */
export function generateInstallmentDates(
  startDateStr: string,
  config: RepeatConfig
): Date[] {
  const count = Math.min(Math.max(Math.floor(config.repeatCount || 1), 1), 120);
  const base = startDateStr ? new Date(`${startDateStr.slice(0, 10)}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) {
    return [];
  }
  base.setHours(12, 0, 0, 0);

  if (count === 1) {
    return [base];
  }

  // Trường hợp 1: Theo số lần lặp với chu kỳ tuần / 2 tuần
  if (config.mode === "BY_COUNT" && (config.intervalUnit === "WEEK" || config.intervalUnit === "BIWEEKLY")) {
    const stepDays = config.intervalUnit === "WEEK" ? 7 : 14;
    const result: Date[] = [];
    for (let i = 0; i < count; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i * stepDays);
      result.push(d);
    }
    return result;
  }

  // Trường hợp 2: Nhiều lần trong tháng (chọn ngày) hoặc Theo ngày cố định trong tháng / hàng tháng
  let daysOfMonth: number[] = [];
  if (config.mode === "MULTI_DAYS_MONTHLY") {
    daysOfMonth = Array.from(
      new Set(
        (config.selectedDays || [])
          .map((n) => Math.min(Math.max(Math.floor(n), 1), 31))
          .filter((n) => !Number.isNaN(n))
      )
    ).sort((a, b) => a - b);
    if (daysOfMonth.length === 0) {
      daysOfMonth = [base.getDate()];
    }
  } else if (config.mode === "FIXED_DAY_MONTHLY") {
    const day = Math.min(Math.max(Math.floor(config.fixedDay || base.getDate()), 1), 31);
    daysOfMonth = [day];
  } else {
    // BY_COUNT với intervalUnit === "MONTH" (mặc định)
    daysOfMonth = [base.getDate()];
  }

  const result: Date[] = [];
  let monthOffset = 0;
  const maxMonths = 180; // an toàn tránh vòng lặp vô hạn

  while (result.length < count && monthOffset < maxMonths) {
    const ref = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1);
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();

    // Khử trùng nếu nhiều ngày bị kẹp về cùng ngày cuối tháng
    const uniqueClampedDays = Array.from(
      new Set(daysOfMonth.map((d) => Math.min(d, lastDay)))
    ).sort((a, b) => a - b);

    for (const day of uniqueClampedDays) {
      const candidate = new Date(year, month, day, 12, 0, 0, 0);
      if (candidate >= base) {
        result.push(candidate);
        if (result.length >= count) break;
      }
    }
    monthOffset++;
  }

  return result;
}
