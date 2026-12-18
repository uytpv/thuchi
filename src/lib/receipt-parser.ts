// Bộ đọc hóa đơn chạy hoàn toàn phía trình duyệt.
// Nhận chữ từ CSV / PDF / OCR rồi trả về danh sách món để người dùng duyệt.
// Không bao giờ gửi file gốc lên máy chủ.

import { isValidISODate } from "./dates";
import { parseAmountToMinor } from "./money";

export type ReceiptDraftItem = {
  rawName: string;
  quantity: number | null;
  unit: string | null;
  unitPriceMinor: number | null;
  amountMinor: number;
};

export type ReceiptParseResult = {
  items: ReceiptDraftItem[];
  storeName: string | null;
  receiptDate: string | null;
  errors: string[];
};

export const RECEIPT_LIMITS = {
  maxItems: 200,
  maxNameLength: 120,
  maxUnitLength: 20,
  maxItemAmountMinor: 1_000_000,
  maxQuantity: 10_000,
} as const;

/** Bỏ dấu tiếng Việt/Phần Lan, viết thường, gộp khoảng trắng. */
export function normalizeProductName(raw: string): string {
  return String(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Đọc số lượng kiểu "1,434" hoặc "1.434" (luôn coi là số thập phân). */
export function parseQuantity(raw: string): number | null {
  let value = String(raw).trim().replace(/\s|\u00a0/g, "").replace(/,/g, ".");
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length > 2) {
    // Nhiều dấu chấm: dấu cuối là thập phân, các dấu trước là phân cách nghìn.
    const decimals = parts.pop() as string;
    value = `${parts.join("")}.${decimals}`;
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeLine(line: string): string {
  return line
    .replace(/\u00a0/g, " ")
    .replace(/[×✕✖]/g, "x")
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP_RE =
  /^(YHTEENSÄ|YHTEENSA|S-ETUALENNUKSET|S-ETU ALENNUKSET|BONUS|ALV|ARVONLISÄVERO|MAKSETTU|MAKSU|KORTTI|S-KORTTI|OSTOS|VAIHTO|RAHASTO|SALDO|LOPPUSUMMA|VEROTON|SÄÄSTÖ|KUITTI|PALVELU|TOIMITUS|TILAUS|ASIAKAS|JÄSEN|TỔNG|TONG|TỔNG CỘNG|TONG CONG|CỘNG|CONG|THÀNH TIỀN|THANH TIEN|THANH TOÁN|THANH TOAN|TIỀN MẶT|TIEN MAT|TIỀN THỪA|TIEN THUA)/i;

const DISCOUNT_SUBLINE_RE =
  /^(NORM\.?|S-ETU|S-ETUALENNUS|KAMPANJA|ALENNUS|DISCOUNT|ETU|TARJOUS)\b/i;

const QTY_UNIT_RE =
  /^(\d+(?:[.,]\d+)?)\s*(KG|KPL|L|G|ML|PKT|PSS|RLL|M)\s*(?:[x*]\s*)?(\d+(?:[.,]\d+)?)\s*(?:€|EUR)?\s*\/\s*(KG|KPL|L|G|ML|PKT|PSS|RLL|M)\b/i;

const QTY_UNIT_NO_PRICE_RE =
  /^(\d+(?:[.,]\d+)?)\s*(KG|KPL|L|G|ML|PKT|PSS|RLL|M)\s+(\d+(?:[.,]\d+)?)\s*(?:€|EUR)?\s*$/i;

const KNOWN_STORE_RE =
  /\b(PRISMA|S-MARKET|ALEPA|K-MARKET|K-CITYMARKET|LIDL|MINIMANI|SALE|MARKET|KAUPPA|HALPA|TOKMANNI)\b/i;

function extractTrailingAmount(line: string): { name: string; amount: string; negative: boolean } | null {
  const decimal = line.match(
    /(-?\d{1,3}(?:[ .]\d{3})*[.,]\d{2}|\d+[.,]\d{2})(-?)\s*(?:€|EUR)?\s*(?:[*A-Z])?\s*$/i
  );
  const integer = decimal
    ? null
    : line.match(/(-?\d{1,3}(?:[ .]\d{3})+|-?\d+)\s*(?:€|EUR|đ|VND)?\s*$/i);
  const match = decimal ?? integer;
  if (!match || match.index === undefined) return null;

  if (integer) {
    const hasThousands = /[ .]\d{3}/.test(match[1]);
    const hasCurrency = /(?:€|EUR|đ|VND)/i.test(match[0]);
    const before = line.slice(0, match.index);
    const hasLeader = /\.{2,}\s*$/.test(before);
    if (!hasThousands && !hasCurrency && !hasLeader) return null;
  }

  const name = line
    .slice(0, match.index)
    .replace(/[\s.·•:]+$/g, "")
    .trim();
  if (!name || !/[A-Za-zÀ-ÖØ-öø-ÿĀ-ž]/.test(name)) return null;
  const negative = match[1].startsWith("-") || match[2] === "-";
  return {
    name,
    amount: match[1].replace(/^-/, ""),
    negative,
  };
}

function parseDateFromLine(line: string): string | null {
  const iso = line.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const value = `${iso[1]}-${iso[2]}-${iso[3]}`;
    if (isValidISODate(value)) return value;
  }
  const local = line.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (!local) return null;
  const year = local[3].length === 2 ? `20${local[3]}` : local[3];
  const value = `${year.padStart(4, "0")}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
  return isValidISODate(value) ? value : null;
}

function toMinor(amount: string, currency: string): number | null {
  const normalized = amount.startsWith("(") && amount.endsWith(")")
    ? `-${amount.slice(1, -1)}`
    : amount;
  return parseAmountToMinor(normalized, currency);
}

function validateItem(item: ReceiptDraftItem, lineLabel: string, errors: string[]): boolean {
  if (!item.rawName) {
    errors.push(`${lineLabel}: thiếu tên món`);
    return false;
  }
  if (item.rawName.length > RECEIPT_LIMITS.maxNameLength) {
    errors.push(`${lineLabel}: tên món quá dài (tối đa ${RECEIPT_LIMITS.maxNameLength} ký tự)`);
    return false;
  }
  if (item.unit && item.unit.length > RECEIPT_LIMITS.maxUnitLength) {
    errors.push(`${lineLabel}: đơn vị quá dài`);
    return false;
  }
  if (Math.abs(item.amountMinor) > RECEIPT_LIMITS.maxItemAmountMinor) {
    errors.push(`${lineLabel}: thành tiền vượt giới hạn`);
    return false;
  }
  if (item.quantity !== null && (item.quantity < 0 || item.quantity > RECEIPT_LIMITS.maxQuantity)) {
    errors.push(`${lineLabel}: số lượng không hợp lệ`);
    return false;
  }
  if (
    item.unitPriceMinor !== null &&
    Math.abs(item.unitPriceMinor) > RECEIPT_LIMITS.maxItemAmountMinor
  ) {
    errors.push(`${lineLabel}: đơn giá vượt giới hạn`);
    return false;
  }
  return true;
}

const EMPTY_RECEIPT_MESSAGE =
  "Không đọc được món nào. Hãy thử ảnh rõ hơn hoặc nhập tay từng món.";

/**
 * Đọc chữ của một hóa đơn (từ PDF hoặc OCR).
 * Ưu tiên định dạng S-ryhmä: dòng món có thành tiền, dòng phụ bên dưới có số lượng × đơn giá.
 * Dừng trước phần tổng/thanh toán để không đọc nhầm thông tin thẻ.
 */
export function parseReceiptText(text: string, currency = "EUR"): ReceiptParseResult {
  const lines = String(text)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(normalizeLine);

  const items: ReceiptDraftItem[] = [];
  const errors: string[] = [];
  let storeName: string | null = null;
  let receiptDate: string | null = null;
  let lastItem: ReceiptDraftItem | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const lineNo = i + 1;

    // Dòng tiêu đề (vd. "ASIAKASOMISTAJAN edut on huomioitu.") có thể bắt đầu
    // bằng từ khóa tổng kết; chỉ dừng khi đã đọc được ít nhất một món.
    if (STOP_RE.test(line)) {
      if (items.length > 0) break;
      continue;
    }

    if (!receiptDate) {
      const date = parseDateFromLine(line);
      if (date) receiptDate = date;
    }

    if (!storeName && i < 10 && KNOWN_STORE_RE.test(line) && !extractTrailingAmount(line)) {
      storeName = line.slice(0, RECEIPT_LIMITS.maxNameLength);
      continue;
    }

    // Dòng phụ: "1,434 KG 1,51 €/KG" hoặc "2 KPL 2,65 €/KPL".
    const qtyUnit = line.match(QTY_UNIT_RE) ?? line.match(QTY_UNIT_NO_PRICE_RE);
    if (qtyUnit && lastItem) {
      const quantity = parseQuantity(qtyUnit[1]);
      const unit = qtyUnit[2].toLowerCase();
      const unitPriceMinor = toMinor(qtyUnit[3], currency);
      if (quantity !== null && quantity >= 0 && quantity <= RECEIPT_LIMITS.maxQuantity) {
        lastItem.quantity = quantity;
      }
      if (unit) lastItem.unit = unit;
      if (unitPriceMinor !== null && Math.abs(unitPriceMinor) <= RECEIPT_LIMITS.maxItemAmountMinor) {
        lastItem.unitPriceMinor = unitPriceMinor;
      }
      continue;
    }

    // Dòng giảm giá / giá gốc: không phải món mới, không cộng trừ lại.
    if (DISCOUNT_SUBLINE_RE.test(line)) continue;

    const parsed = extractTrailingAmount(line);
    if (!parsed) continue;

    const amountMinor = toMinor(parsed.amount, currency);
    if (amountMinor === null) {
      errors.push(`Dòng ${lineNo}: không đọc được thành tiền "${parsed.amount}"`);
      continue;
    }

    const item: ReceiptDraftItem = {
      rawName: parsed.name,
      quantity: null,
      unit: null,
      unitPriceMinor: null,
      amountMinor: parsed.negative ? -Math.abs(amountMinor) : amountMinor,
    };
    if (!validateItem(item, `Dòng ${lineNo}`, errors)) continue;

    items.push(item);
    lastItem = item;
    if (items.length >= RECEIPT_LIMITS.maxItems) {
      errors.push(`Hóa đơn có quá nhiều món (tối đa ${RECEIPT_LIMITS.maxItems}).`);
      break;
    }
  }

  if (items.length === 0 && errors.length === 0) {
    errors.push(EMPTY_RECEIPT_MESSAGE);
  }

  return { items, storeName, receiptDate, errors };
}

/** Gộp kết quả đọc nhiều ảnh của cùng một bill (mỗi ảnh là một phần hoặc một tờ). */
export function mergeReceiptParseResults(results: ReceiptParseResult[]): ReceiptParseResult {
  const items: ReceiptDraftItem[] = [];
  const errors: string[] = [];
  let storeName: string | null = null;
  let receiptDate: string | null = null;
  let tooMany = false;

  for (const result of results) {
    if (!storeName && result.storeName) storeName = result.storeName;
    if (!receiptDate && result.receiptDate) receiptDate = result.receiptDate;
    for (const error of result.errors) {
      if (result.items.length === 0 && error === EMPTY_RECEIPT_MESSAGE) continue;
      if (!errors.includes(error)) errors.push(error);
    }
    for (const item of result.items) {
      if (items.length >= RECEIPT_LIMITS.maxItems) {
        tooMany = true;
        break;
      }
      items.push(item);
    }
  }

  if (tooMany) {
    const message = `Hóa đơn có quá nhiều món (tối đa ${RECEIPT_LIMITS.maxItems}).`;
    if (!errors.includes(message)) errors.push(message);
  }
  if (items.length === 0 && errors.length === 0) {
    errors.push(EMPTY_RECEIPT_MESSAGE);
  }
  return { items, storeName, receiptDate, errors };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function detectDelimiter(text: string): string {
  const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
  let semicolons = 0;
  let commas = 0;
  let quoted = false;
  for (const char of firstLine) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === ";") semicolons++;
    else if (!quoted && char === ",") commas++;
  }
  return semicolons >= commas ? ";" : ",";
}

function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      row.push(field);
      field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function columnIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((h) => aliases.includes(h));
}

/** Đọc CSV mẫu ten_mon;so_luong;don_vi;don_gia;thanh_tien (hoặc tên cột tiếng Anh). */
export function parseReceiptCsv(text: string, currency = "EUR"): ReceiptParseResult {
  const clean = String(text).replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(clean);
  const rows = splitDelimited(clean, delimiter);
  const errors: string[] = [];
  const items: ReceiptDraftItem[] = [];

  if (rows.length === 0) {
    return { items, storeName: null, receiptDate: null, errors: ["Tệp CSV trống."] };
  }

  const headers = rows[0].map(normalizeHeader);
  const nameCol = columnIndex(headers, ["ten_mon", "name", "item", "san_pham", "product", "ten"]);
  const quantityCol = columnIndex(headers, ["so_luong", "quantity", "qty", "sl"]);
  const unitCol = columnIndex(headers, ["don_vi", "unit", "dvt", "donvi"]);
  const unitPriceCol = columnIndex(headers, ["don_gia", "unit_price", "price", "gia", "dongia"]);
  const amountCol = columnIndex(headers, ["thanh_tien", "amount", "total", "tong", "thanhtien"]);

  if (nameCol < 0 || amountCol < 0) {
    return {
      items,
      storeName: null,
      receiptDate: null,
      errors: ["CSV cần có cột ten_mon (name) và thanh_tien (amount)."],
    };
  }

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell) => !cell.trim())) continue;
    const lineNo = i + 1;
    const rawName = (row[nameCol] ?? "").trim();
    const amountRaw = (row[amountCol] ?? "").trim();

    if (!rawName) {
      errors.push(`Dòng ${lineNo}: thiếu tên món`);
      continue;
    }
    if (!amountRaw) {
      errors.push(`Dòng ${lineNo}: thiếu thành tiền`);
      continue;
    }

    const amountMinor = toMinor(amountRaw, currency);
    if (amountMinor === null) {
      errors.push(`Dòng ${lineNo}: thành tiền không hợp lệ "${amountRaw}"`);
      continue;
    }

    let quantity: number | null = null;
    if (quantityCol >= 0 && (row[quantityCol] ?? "").trim()) {
      quantity = parseQuantity(row[quantityCol]);
      if (quantity === null) {
        errors.push(`Dòng ${lineNo}: số lượng không hợp lệ "${row[quantityCol]}"`);
        continue;
      }
    }

    let unitPriceMinor: number | null = null;
    if (unitPriceCol >= 0 && (row[unitPriceCol] ?? "").trim()) {
      unitPriceMinor = toMinor(row[unitPriceCol], currency);
      if (unitPriceMinor === null) {
        errors.push(`Dòng ${lineNo}: đơn giá không hợp lệ "${row[unitPriceCol]}"`);
        continue;
      }
    }

    const item: ReceiptDraftItem = {
      rawName,
      quantity,
      unit: unitCol >= 0 ? (row[unitCol] ?? "").trim() || null : null,
      unitPriceMinor,
      amountMinor,
    };
    if (!validateItem(item, `Dòng ${lineNo}`, errors)) continue;
    items.push(item);
    if (items.length >= RECEIPT_LIMITS.maxItems) {
      errors.push(`Hóa đơn có quá nhiều món (tối đa ${RECEIPT_LIMITS.maxItems}).`);
      break;
    }
  }

  if (items.length === 0 && errors.length === 0) {
    errors.push("CSV không có dòng món nào.");
  }

  return { items, storeName: null, receiptDate: null, errors };
}
