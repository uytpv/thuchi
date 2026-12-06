// Tên đăng nhập: chữ thường, số và dấu gạch dưới; tự bỏ dấu tiếng Việt.
// Dùng chung cho cả client (gợi ý khi gõ tên) và server (kiểm tra lại).

export const USERNAME_MIN = 2;
export const USERNAME_MAX = 20;

/** "Tuyết Minh" → "tuyet_minh", "Đức" → "duc" */
export function slugifyUsername(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, USERNAME_MAX);
}

/** Làm sạch tên đăng nhập người dùng gõ tay (giữ dấu gạch dưới). */
export function normalizeUsername(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/^_+|_+$/g, "")
    .slice(0, USERNAME_MAX);
}

/** 2–20 ký tự, bắt đầu và kết thúc bằng chữ/số. */
export function isValidUsername(username: string): boolean {
  return new RegExp(
    `^[a-z0-9][a-z0-9_]{${USERNAME_MIN - 2},${USERNAME_MAX - 2}}[a-z0-9]$`
  ).test(username);
}
