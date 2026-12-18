// Kiểm thử bộ đọc hóa đơn bằng fixture chữ (không cần mạng).
// Chạy: npx tsx scripts/receipt-parser-test.ts

import assert from "node:assert/strict";
import {
  mergeReceiptParseResults,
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

// Ảnh chụp màn hình điện thoại của Prisma Tuusula (OCR Tesseract fin+eng):
// dòng "ASIAKASOMISTAJAN edut on huomioitu." nằm trước danh sách món.
const phoneScreenshotBill1 = `17.44 O) 3 R KI ull all 080 %
< Receipt |
PRISMA TUUSULA

Autoasemankatu 4, 04300 Tuusula

01076 57600 (pvm/mpm)

HOK-Elanto Liiketoiminta Oy, 1837957-3
Avoinna ma-su 6-24

Ke12  M@18359/1133 18.12.2026 13:29
ASIAKASOMISTAJAN edut on huomioitu.

VOI NORMAALISUOLAINEN 3,85
LEIVONTAMARGARIINI LAKTOOSITON 2,85
OIVARIINI NORMAALISUOLAINEN 3,49
MANTELILASTU 1,95
WANHANAJAN NAKKI 4,49
YHTEENSÄ 16,63
BONUSTA KERRYTTÄVÄT OSTOT 16,63
Jäsennumero **** **8070

VISA Debit: € 16,63
Hyväksytty
`;

const screenshotParsed = parseReceiptText(phoneScreenshotBill1, "EUR");
assert.equal(
  screenshotParsed.errors.length,
  0,
  `Ảnh chụp màn hình không được có lỗi: ${screenshotParsed.errors.join("; ")}`
);
assert.equal(screenshotParsed.items.length, 5, "Ảnh chụp màn hình phải đọc đủ 5 món");
assert.equal(screenshotParsed.storeName, "PRISMA TUUSULA");
assert.equal(screenshotParsed.receiptDate, "2026-12-18");
assert.deepEqual(
  screenshotParsed.items.map((item) => [item.rawName, item.amountMinor]),
  [
    ["VOI NORMAALISUOLAINEN", 385],
    ["LEIVONTAMARGARIINI LAKTOOSITON", 285],
    ["OIVARIINI NORMAALISUOLAINEN", 349],
    ["MANTELILASTU", 195],
    ["WANHANAJAN NAKKI", 449],
  ]
);
assert.equal(
  screenshotParsed.items.reduce((sum, item) => sum + item.amountMinor, 0),
  1663,
  "Tổng 5 món của ảnh chụp màn hình phải là 16,63 €"
);

const phoneScreenshotBill2 = `PRISMA TUUSULA
18.12.2026 13:39
ASIAKASOMISTAJAN edut on huomioitu.

HIIVA 0,25
MUSTIKKA 3,59
YHTEENSÄ 3,84
BONUSTA KERRYTTÄVÄT OSTOT 3,84
Jäsennumero **** **8070
VISA Debit: € 3,84
Hyväksytty
`;

const screenshotParsed2 = parseReceiptText(phoneScreenshotBill2, "EUR");
assert.equal(screenshotParsed2.errors.length, 0);
assert.equal(screenshotParsed2.items.length, 2, "Ảnh chụp màn hình thứ hai phải đọc đủ 2 món");
assert.deepEqual(
  screenshotParsed2.items.map((item) => [item.rawName, item.amountMinor]),
  [
    ["HIIVA", 25],
    ["MUSTIKKA", 359],
  ]
);

const mergedScreenshots = mergeReceiptParseResults([
  screenshotParsed,
  screenshotParsed2,
]);
assert.equal(mergedScreenshots.items.length, 7, "Gộp 2 ảnh phải đủ 7 món");
assert.equal(
  mergedScreenshots.items.reduce((sum, item) => sum + item.amountMinor, 0),
  2047,
  "Tổng 2 ảnh phải là 20,47 €"
);
assert.equal(mergedScreenshots.storeName, "PRISMA TUUSULA");
assert.equal(mergedScreenshots.receiptDate, "2026-12-18");
assert.equal(mergedScreenshots.errors.length, 0);

// Ảnh phụ chỉ có tổng (không có món) không được làm hỏng kết quả ảnh chính.
const emptyPart = parseReceiptText("YHTEENSÄ 16,63\n", "EUR");
assert.equal(emptyPart.items.length, 0);
const mergedWithEmpty = mergeReceiptParseResults([screenshotParsed, emptyPart]);
assert.equal(mergedWithEmpty.items.length, 5);
assert.equal(mergedWithEmpty.errors.length, 0);

assert.equal(normalizeProductName("  BANAANI   CHIQUITA "), "banaani chiquita");
assert.equal(normalizeProductName("TÄYSMAITO LAKTOOSITON"), "taysmaito laktoositon");
assert.equal(normalizeProductName("Đường trắng"), "duong trang");

console.log("✅ receipt-parser: tất cả kiểm thử đạt");
console.log(`   Fixture: ${parsed.items.length} món, tổng ${total} minor unit`);
