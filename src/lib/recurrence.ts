// Chuyển dữ liệu form (kiểu cũ) sang cấu hình lặp mới của ScheduledItem.

export function mapFrequencyToRecurrence(body: {
  frequency?: string;
  recurrence?: string;
  dueDay?: number | string;
  secondDueDay?: number | string;
  daysOfMonth?: number[];
  dayOfWeek?: number;
}): { recurrence: string; daysOfMonth: number[]; dayOfWeek: number | null } {
  if (body.recurrence) {
    return {
      recurrence: String(body.recurrence),
      daysOfMonth: body.daysOfMonth ?? (body.dueDay ? [Number(body.dueDay)] : []),
      dayOfWeek: body.dayOfWeek ?? null,
    };
  }

  const frequency = String(body.frequency ?? "MONTHLY");
  const day = body.dueDay ? Number(body.dueDay) : null;
  const second = body.secondDueDay ? Number(body.secondDueDay) : null;

  switch (frequency) {
    case "ONE_TIME":
      return { recurrence: "NONE", daysOfMonth: [], dayOfWeek: null };
    case "WEEKLY":
      return { recurrence: "WEEKLY", daysOfMonth: [], dayOfWeek: body.dayOfWeek ?? null };
    case "BIWEEKLY":
      return { recurrence: "BIWEEKLY", daysOfMonth: [], dayOfWeek: body.dayOfWeek ?? null };
    case "TWICE_MONTHLY":
      return {
        recurrence: "MULTI_DAY_MONTHLY",
        daysOfMonth: [day, second].filter((n): n is number => !!n && n >= 1 && n <= 31),
        dayOfWeek: null,
      };
    case "QUARTERLY":
      return { recurrence: "QUARTERLY", daysOfMonth: day ? [day] : [], dayOfWeek: null };
    case "YEARLY":
      return { recurrence: "YEARLY", daysOfMonth: day ? [day] : [], dayOfWeek: null };
    default:
      return { recurrence: "MONTHLY", daysOfMonth: day ? [day] : [], dayOfWeek: null };
  }
}
