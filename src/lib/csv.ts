// Đọc sao kê ngân hàng CSV (S-Pankki, Holvi, ACB...) một cách linh hoạt.
// Hỗ trợ phân cách , ; tab, số thập phân kiểu Phần Lan (1 234,56) hoặc (1234.56),
// ngày DD.MM.YYYY | DD/MM/YYYY | YYYY-MM-DD, và encoding UTF-8 / Windows-1252.

export type ParsedCsvRow = {
  date: string; // YYYY-MM-DD
  description: string;
  amountMinor: number; // dương = thu, âm = chi
  currency?: string;
  raw: string[];
};

export type ParseCsvResult = {
  rows: ParsedCsvRow[];
  skipped: { line: number; reason: string }[];
  delimiter: string;
  headerFound: boolean;
  encoding: string;
};

function decode(buffer: ArrayBuffer): { text: string; encoding: string } {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return { text, encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(buffer), encoding: "windows-1252" };
  }
}

function detectDelimiter(line: string): string {
  const candidates = [";", ",", "\t", "|"];
  let best = ",";
  let bestCount = 0;
  for (const c of candidates) {
    const count = line.split(c).length - 1;
    if (count > bestCount) {
      best = c;
      bestCount = count;
    }
  }
  return best;
}

/** Tách một dòng CSV có hỗ trợ dấu ngoặc kép. */
export function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  out.push(current.trim());
  return out;
}

const MONTHS: Record<string, number> = {
  tammi: 1, helmi: 2, maalis: 3, huhti: 4, touko: 5, kesä: 6, heinä: 7, elo: 8, syys: 9, loka: 10, marras: 11, joulu: 12,
};

/** Đọc ngày ở nhiều định dạng, trả về YYYY-MM-DD. */
export function parseCsvDate(raw: string): string | null {
  const value = raw.trim().replace(/^"|"$/g, "");
  if (!value) return null;

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;

  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(value);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;

  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2})$/.exec(value);
  if (m) return `20${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;

  // 3.12.2026 (không có số 0 đứng trước) đã được xử lý ở trên
  // 12. joulukuuta 2026
  const finnish = /^(\d{1,2})\.?\s*([a-zäöå]+)t?a?\s*(\d{4})$/i.exec(value);
  if (finnish) {
    const key = finnish[2].toLowerCase().slice(0, 5);
    const month = MONTHS[key];
    if (month) return `${finnish[3]}-${String(month).padStart(2, "0")}-${finnish[1].padStart(2, "0")}`;
  }

  return null;
}

/** Đọc số tiền kiểu "1 234,56", "-12,34 €", "1,234.56". */
export function parseCsvAmount(raw: string, currency: string = "EUR"): number | null {
  let value = raw
    .replace(/\s|\u00a0/g, "")
    .replace(/[€$₫]/g, "")
    .replace(/^"(.*)"$/, "$1")
    .trim();
  if (!value) return null;

  let negative = false;
  if (value.startsWith("-")) {
    negative = true;
    value = value.slice(1);
  } else if (value.startsWith("+")) {
    value = value.slice(1);
  }
  // Kế toán: (1 234,56) = âm
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }

  const lastComma = value.lastIndexOf(",");
  const lastDot = value.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) value = value.replace(/\./g, "").replace(",", ".");
    else value = value.replace(/,/g, "");
  } else if (lastComma > -1) {
    const decimals = value.length - lastComma - 1;
    const parts = value.split(",");
    if (decimals === 3 && parts.length > 1 && parts[0].length <= 3 && parts.slice(1).every((p) => p.length === 3)) {
      value = value.replace(/,/g, "");
    } else {
      value = value.replace(",", ".");
    }
  } else if (lastDot > -1) {
    const decimals = value.length - lastDot - 1;
    const parts = value.split(".");
    if (decimals === 3 && parts.length > 1 && parts[0].length <= 3 && parts.slice(1).every((p) => p.length === 3)) {
      value = value.replace(/\./g, "");
    }
  }

  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const digits = currency === "VND" ? 0 : 2;
  const minor = Math.round(num * 10 ** digits);
  return negative ? -minor : minor;
}

type ColumnMap = {
  date: number;
  description: number;
  amount: number;
  debit?: number;
  credit?: number;
  currency?: number;
};

function findColumns(header: string[]): ColumnMap | null {
  const norm = header.map((h) => h.toLowerCase().replace(/["']/g, "").trim());

  const dateIdx = norm.findIndex((h) =>
    /päivä|pvm|date|ngày|ngay|kirjaus/.test(h)
  );
  const amountIdx = norm.findIndex((h) => /määrä|maara|amount|summa|số tiền|so tien|arvo/.test(h));
  const debitIdx = norm.findIndex((h) => /debit|veloitus|ghi nợ|no\b/.test(h));
  const creditIdx = norm.findIndex((h) => /credit|hyvitys|ghi có|co\b/.test(h));
  const descIdx = norm.findIndex((h) =>
    /saaja|maksaja|viesti|kuvaus|selite|description|mô tả|mo ta|diễn giải|dien giai|payee|nội dung/.test(h)
  );
  const currencyIdx = norm.findIndex((h) => /valuutta|currency|tiền tệ|loại tiền/.test(h));

  if (dateIdx === -1) return null;
  if (amountIdx === -1 && (debitIdx === -1 || creditIdx === -1)) return null;

  return {
    date: dateIdx,
    description: descIdx >= 0 ? descIdx : -1,
    amount: amountIdx,
    debit: debitIdx >= 0 ? debitIdx : undefined,
    credit: creditIdx >= 0 ? creditIdx : undefined,
    currency: currencyIdx >= 0 ? currencyIdx : undefined,
  };
}

/** Tìm dòng tiêu đề trong 15 dòng đầu. */
function findHeader(lines: string[], delimiter: string): { index: number; columns: ColumnMap } | null {
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.length < 2) continue;
    const columns = findColumns(cells);
    if (columns) return { index: i, columns };
  }
  return null;
}

export function parseBankCsv(buffer: ArrayBuffer, defaultCurrency: string = "EUR"): ParseCsvResult {
  const { text, encoding } = decode(buffer);
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const skipped: { line: number; reason: string }[] = [];

  if (lines.length === 0) {
    return { rows: [], skipped, delimiter: ",", headerFound: false, encoding };
  }

  const delimiter = detectDelimiter(lines[0]);
  const header = findHeader(lines, delimiter);

  let columns: ColumnMap;
  let startLine: number;

  if (header) {
    columns = header.columns;
    startLine = header.index + 1;
  } else {
    // Không có tiêu đề: thử đoán theo thứ tự date, description, amount
    columns = { date: 0, description: 1, amount: 2 };
    startLine = 0;
  }

  const rows: ParsedCsvRow[] = [];

  for (let i = startLine; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.length < 2) continue;

    const date = parseCsvDate(cells[columns.date] ?? "");
    if (!date) {
      skipped.push({ line: i + 1, reason: "Không đọc được ngày" });
      continue;
    }

    const rowCurrency = columns.currency !== undefined ? cells[columns.currency]?.toUpperCase() : undefined;
    const currency = rowCurrency === "VND" || rowCurrency === "EUR" ? rowCurrency : defaultCurrency;

    let amountMinor: number | null = null;
    if (columns.debit !== undefined && columns.credit !== undefined) {
      const debit = parseCsvAmount(cells[columns.debit] ?? "", currency);
      const credit = parseCsvAmount(cells[columns.credit] ?? "", currency);
      if (debit && debit !== 0) amountMinor = -Math.abs(debit);
      else if (credit && credit !== 0) amountMinor = Math.abs(credit);
    }
    if (amountMinor === null) {
      amountMinor = parseCsvAmount(cells[columns.amount] ?? "", currency);
    }

    if (amountMinor === null || amountMinor === 0) {
      skipped.push({ line: i + 1, reason: "Không đọc được số tiền" });
      continue;
    }

    const description =
      columns.description >= 0
        ? [cells[columns.description], cells[columns.description + 1]].filter(Boolean).join(" — ").slice(0, 180)
        : "";

    rows.push({
      date,
      description: description || "Giao dịch ngân hàng",
      amountMinor,
      currency,
      raw: cells,
    });
  }

  return { rows, skipped, delimiter, headerFound: Boolean(header), encoding };
}
