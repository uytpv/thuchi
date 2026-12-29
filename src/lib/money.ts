// Tiện ích tiền tệ: mọi số tiền lưu dạng số nguyên "minor unit".
// EUR -> cent, VND -> đồng (không có phần lẻ).

export type Currency = "EUR" | "VND" | "USD" | "CAD";

export const CURRENCIES: Currency[] = ["EUR", "VND", "USD", "CAD"];

export type ExchangeRates = Partial<Record<Currency, number>>;

export const DEFAULT_EXCHANGE_RATES: Record<Currency, number> = {
  EUR: 1,
  VND: 27000,
  USD: 1.08,
  CAD: 1.5,
};

export function parseExchangeRates(raw: string | null | undefined, eurVndRate?: number): Record<Currency, number> {
  const base: Record<Currency, number> = {
    ...DEFAULT_EXCHANGE_RATES,
    ...(eurVndRate && eurVndRate > 0 ? { VND: eurVndRate } : {}),
  };
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const c of CURRENCIES) {
      if (c === "EUR") continue;
      const val = Number(parsed[c]);
      if (Number.isFinite(val) && val > 0) base[c] = val;
    }
  } catch {
    // ignore invalid JSON
  }
  return base;
}

/** Số chữ số thập phân của một đơn vị tiền tệ. */
export function minorDigits(currency: string): number {
  return currency === "VND" ? 0 : 2;
}

/** Đọc số tiền người dùng nhập ("1 234,56" | "1,234.56" | "1234.5") thành minor unit.
 *  Hỗ trợ cả biểu thức số học đơn giản: "15+2", "1200/3", "(10+5)*2". */
export function parseAmountToMinor(input: string | number, currency: string): number | null {
  const value = evaluateAmountExpression(input);
  if (value === null) return null;
  return Math.round(value * 10 ** minorDigits(currency));
}

/** Chuỗi có chứa phép tính (không tính dấu âm ở đầu) hay không. */
export function isAmountExpression(input: string | number): boolean {
  if (typeof input !== "string") return false;
  const raw = input.replace(/[\s\u00a0€$₫]/g, "").replace(/^-/, "");
  return /[+\-*/×xX÷()]/.test(raw);
}

/**
 * Tính giá trị biểu thức số học chỉ gồm + - * x / và ngoặc.
 * Không dùng eval; mỗi con số được đọc theo đúng quy ước tiền tệ của app.
 * Trả về null nếu chuỗi rỗng, sai cú pháp hoặc chia cho 0.
 */
export function evaluateAmountExpression(input: string | number): number | null {
  if (typeof input === "number") {
    return Number.isFinite(input) ? input : null;
  }

  const raw = String(input)
    .replace(/[\s\u00a0€$₫]/g, "")
    .replace(/[×xX]/g, "*")
    .replace(/÷/g, "/");
  if (!raw) return null;
  if (!/^[\d.,+\-*/()]+$/.test(raw)) return null;

  let pos = 0;

  const parseNumber = (): number | null => {
    const start = pos;
    while (pos < raw.length && /[\d.,]/.test(raw[pos])) pos++;
    if (pos === start) return null;
    return parseAmountToken(raw.slice(start, pos));
  };

  const parseFactor = (): number | null => {
    const ch = raw[pos];
    if (ch === "+") {
      pos++;
      return parseFactor();
    }
    if (ch === "-") {
      pos++;
      const value = parseFactor();
      return value === null ? null : -value;
    }
    if (ch === "(") {
      pos++;
      const value = parseExpression();
      if (value === null || raw[pos] !== ")") return null;
      pos++;
      return value;
    }
    return parseNumber();
  };

  const parseTerm = (): number | null => {
    let value = parseFactor();
    if (value === null) return null;
    while (raw[pos] === "*" || raw[pos] === "/") {
      const op = raw[pos++];
      const rhs = parseFactor();
      if (rhs === null) return null;
      if (op === "/") {
        if (rhs === 0) return null;
        value = value / rhs;
      } else {
        value = value * rhs;
      }
    }
    return value;
  };

  const parseExpression = (): number | null => {
    let value = parseTerm();
    if (value === null) return null;
    while (raw[pos] === "+" || raw[pos] === "-") {
      const op = raw[pos++];
      const rhs = parseTerm();
      if (rhs === null) return null;
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  };

  const result = parseExpression();
  if (result === null || pos !== raw.length) return null;
  if (!Number.isFinite(result) || Math.abs(result) > 1e15) return null;
  return result;
}

/** Đọc một con số đơn lẻ theo quy ước "1 234,56" / "1,234.56" / "1234.5". */
function parseAmountToken(raw: string): number | null {
  if (!raw || !/^-?[\d.,]+$/.test(raw)) return null;

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");

  if (lastComma > -1 && lastDot > -1) {
    // Cả hai dấu: dấu đứng sau là dấu thập phân
    if (lastComma > lastDot) {
      raw = raw.replace(/\./g, "").replace(",", ".");
    } else {
      raw = raw.replace(/,/g, "");
    }
  } else if (lastComma > -1) {
    const decimals = raw.length - lastComma - 1;
    // "1,234" hoặc "1,234,567" -> phân cách nghìn; "12,5" -> thập phân
    if (decimals === 3 && raw.split(",").length > 1 && partsLookLikeThousands(raw, ",")) {
      raw = raw.replace(/,/g, "");
    } else {
      raw = raw.replace(",", ".");
    }
  } else if (lastDot > -1) {
    const decimals = raw.length - lastDot - 1;
    if (decimals === 3 && partsLookLikeThousands(raw, ".")) {
      raw = raw.replace(/\./g, "");
    }
  }

  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function partsLookLikeThousands(raw: string, sep: string): boolean {
  const parts = raw.split(sep);
  return parts.length > 1 && parts.every((p, i) => (i === 0 ? /^-?\d{1,3}$/.test(p) : /^\d{3}$/.test(p)));
}

/** Chuyển minor unit thành số thực để hiển thị/tính toán. */
export function minorToNumber(minor: number, currency: string): number {
  return minor / 10 ** minorDigits(currency);
}

/** Định dạng tiền để hiển thị. */
export function formatMoney(minor: number, currency: string, opts?: { withSymbol?: boolean }): string {
  const withSymbol = opts?.withSymbol ?? true;
  const value = minorToNumber(minor, currency);
  const locale = currency === "VND" ? "vi-VN" : currency === "USD" || currency === "CAD" ? "en-US" : "fi-FI";
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: minorDigits(currency),
    maximumFractionDigits: minorDigits(currency),
  }).format(value);
  if (!withSymbol) return formatted;
  if (currency === "VND") return `${formatted} ₫`;
  if (currency === "USD") return `$${formatted}`;
  if (currency === "CAD") return `CA$${formatted}`;
  return `${formatted} €`;
}

/**
 * Giá trị của 1 minor unit quy ra EUR minor unit.
 * - EUR: 1
 * - VND: 1 EUR = eurVndRate VND -> 1 VND = 100 / eurVndRate cent
 * - USD/CAD: 1 EUR = rate USD/CAD -> 1 cent = 1 / rate EUR cent
 */
export function fxToEur(currency: string, eurVndRate: number, rates?: ExchangeRates): number {
  if (currency === "VND") {
    const rate = rates?.VND && rates.VND > 0 ? rates.VND : eurVndRate > 0 ? eurVndRate : 27000;
    return 100 / rate;
  }
  if (currency === "USD" || currency === "CAD") {
    const rate = rates?.[currency] && rates[currency]! > 0 ? rates[currency]! : DEFAULT_EXCHANGE_RATES[currency];
    return 1 / rate;
  }
  return 1;
}

/** Quy đổi một số tiền minor unit sang EUR minor unit. */
export function toEurMinor(amountMinor: number, currency: string, eurVndRate: number, rates?: ExchangeRates): number {
  return Math.round(amountMinor * fxToEur(currency, eurVndRate, rates));
}

/** Quy đổi EUR minor -> tiền tệ đích (dùng cho hiển thị tổng). */
export function eurMinorToCurrency(
  eurMinor: number,
  currency: string,
  eurVndRate: number,
  rates?: ExchangeRates
): number {
  if (currency === "VND") {
    const rate = rates?.VND && rates.VND > 0 ? rates.VND : eurVndRate > 0 ? eurVndRate : 27000;
    return Math.round((eurMinor / 100) * rate);
  }
  if (currency === "USD" || currency === "CAD") {
    const rate = rates?.[currency] && rates[currency]! > 0 ? rates[currency]! : DEFAULT_EXCHANGE_RATES[currency];
    return Math.round(eurMinor * rate);
  }
  return eurMinor;
}

/** Quy đổi trực tiếp một số tiền minor giữa hai loại tiền tệ. */
export function convertMinor(
  amountMinor: number,
  fromCurrency: string,
  toCurrency: string,
  eurVndRate: number,
  rates?: ExchangeRates
): number {
  if (fromCurrency === toCurrency) return amountMinor;
  const eurMinor = toEurMinor(amountMinor, fromCurrency, eurVndRate, rates);
  return eurMinorToCurrency(eurMinor, toCurrency, eurVndRate, rates);
}
