// Kiểm thử bộ đọc hóa đơn bằng fixture chữ (không cần mạng).
// Chạy: npx tsx scripts/receipt-parser-test.ts

import assert from "node:assert/strict";
import {
  normalizeProductName,
  parseReceiptCsv,
  parseReceiptText,
  type ReceiptDraftItem,
} from "../src/lib/receipt-parser";

const fixture = `PRISMA TUUSULA
17.12.2026
CHILI NUTS 2,79
XTRA VEHNÄPAAHTO 500G 0,98
KLEMENTIINI 0,62
0,788 KG 0,79 €/KG
BANAANI CHIQUITA 2,17
1,434 KG 1,51 €/KG
ORIGINAL PIPARKAKKU 5,30
2 KPL 2,65 €/KPL
OMENA RED DELICIOUS 0,55
0,697 KG 0,79 €/KG
ISOT VAPAAN KANAN MUNAT L15 4,35
KM YLEISPERUNA 2KG 1,27
PERSIMON 2,73
1,140 KG 2,39 €/KG
TÄYSMAITO LAKTOOSITON UHT 3,98
2 KPL 1,99 €/KPL
KAURAJUOMA IKAFFE 1,94
YHTEENSÄ 26,68
S-ETUALENNUKSET -0,50
BONUS 0,20
ALV 24 % 5,16
KORTTI 1234 26,68
`;

const parsed = parseReceiptText(fixture, "EUR");
assert.equal(parsed.errors.length, 0, `Không được có lỗi: ${parsed.errors.join("; ")}`);
assert.equal(parsed.items.length, 11, "Fixture phải đọc đủ 11 món");
assert.equal(parsed.storeName, "PRISMA TUUSULA");
assert.equal(parsed.receiptDate, "2026-12-17");

const total = parsed.items.reduce((sum, item) => sum + item.amountMinor, 0);
assert.equal(total, 2668, "Tổng 11 món phải là 26,68 €");

const byName = new Map(parsed.items.map((item) => [item.rawName, item]));
const expected: Array<[string, Partial<ReceiptDraftItem>]> = [
  ["CHILI NUTS", { amountMinor: 279 }],
  ["XTRA VEHNÄPAAHTO 500G", { amountMinor: 98 }],
  ["KLEMENTIINI", { amountMinor: 62, quantity: 0.788, unit: "kg", unitPriceMinor: 79 }],
  ["BANAANI CHIQUITA", { amountMinor: 217, quantity: 1.434, unit: "kg", unitPriceMinor: 151 }],
  ["ORIGINAL PIPARKAKKU", { amountMinor: 530, quantity: 2, unit: "kpl", unitPriceMinor: 265 }],
  ["OMENA RED DELICIOUS", { amountMinor: 55, quantity: 0.697, unit: "kg", unitPriceMinor: 79 }],
  ["ISOT VAPAAN KANAN MUNAT L15", { amountMinor: 435 }],
  ["KM YLEISPERUNA 2KG", { amountMinor: 127 }],
  ["PERSIMON", { amountMinor: 273, quantity: 1.14, unit: "kg", unitPriceMinor: 239 }],
  ["TÄYSMAITO LAKTOOSITON UHT", { amountMinor: 398, quantity: 2, unit: "kpl", unitPriceMinor: 199 }],
  ["KAURAJUOMA IKAFFE", { amountMinor: 194 }],
];

for (const [name, fields] of expected) {
  const item = byName.get(name);
  assert.ok(item, `Thiếu món ${name}`);
  for (const [key, value] of Object.entries(fields)) {
    assert.equal(item[key as keyof ReceiptDraftItem], value, `${name}.${key}`);
  }
}

// Không đọc nhầm phần tổng / thẻ / thuế thành món.
assert.ok(!parsed.items.some((item) => /YHTEENSÄ|BONUS|ALV|KORTTI/i.test(item.rawName)));

const csv = `ten_mon;so_luong;don_vi;don_gia;thanh_tien
BANAANI CHIQUITA;1,434;kg;1,51;2,17
ORIGINAL PIPARKAKKU;2;kpl;2,65;5,30
`;
const csvParsed = parseReceiptCsv(csv, "EUR");
assert.equal(csvParsed.errors.length, 0, `CSV lỗi: ${csvParsed.errors.join("; ")}`);
assert.equal(csvParsed.items.length, 2);
assert.equal(csvParsed.items[0].amountMinor, 217);
assert.equal(csvParsed.items[0].quantity, 1.434);
assert.equal(csvParsed.items[1].amountMinor, 530);
assert.equal(csvParsed.items[1].unitPriceMinor, 265);

const englishCsv = `name,quantity,unit,unit_price,amount
"BANAANI, CHIQUITA",1.434,kg,1.51,2.17
`;
const englishParsed = parseReceiptCsv(englishCsv, "EUR");
assert.equal(englishParsed.errors.length, 0, `CSV tiếng Anh lỗi: ${englishParsed.errors.join("; ")}`);
assert.equal(englishParsed.items[0].rawName, "BANAANI, CHIQUITA");
assert.equal(englishParsed.items[0].amountMinor, 217);

const brokenCsv = `ten_mon;thanh_tien
BANAANI;2,17
SUA;abc
`;
const broken = parseReceiptCsv(brokenCsv, "EUR");
assert.equal(broken.items.length, 1);
assert.ok(broken.errors.some((error) => error.includes("Dòng 3")), "Phải báo đúng dòng lỗi");

const generic = `CỬA HÀNG ABC
17/12/2026
Gạo ST25 ........ 120.000
Nước mắm ....... 45.000
TỔNG CỘNG 165.000
`;
const genericParsed = parseReceiptText(generic, "VND");
assert.equal(genericParsed.items.length, 2, `Generic phải đọc 2 món: ${genericParsed.errors.join("; ")}`);
assert.equal(genericParsed.items[0].amountMinor, 120000);
assert.equal(genericParsed.items[1].amountMinor, 45000);

assert.equal(normalizeProductName("  BANAANI   CHIQUITA "), "banaani chiquita");
assert.equal(normalizeProductName("TÄYSMAITO LAKTOOSITON"), "taysmaito laktoositon");
assert.equal(normalizeProductName("Đường trắng"), "duong trang");

console.log("✅ receipt-parser: tất cả kiểm thử đạt");
console.log(`   Fixture: ${parsed.items.length} món, tổng ${total} minor unit`);
