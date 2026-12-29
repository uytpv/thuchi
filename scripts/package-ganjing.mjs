import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execSync } from "node:child_process";

const ROOT = process.cwd();
const GANJING_DIR = path.join(ROOT, "ganjing");
const DIST_DIR = path.join(ROOT, "dist");
const ZIP_PATH = path.join(DIST_DIR, "thu-chi-ganjing.zip");

function createPng512(outPath) {
  const width = 512;
  const height = 512;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const inInner = x >= 96 && x < 416 && y >= 96 && y < 416;
      if (inInner) {
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      } else {
        raw[px] = 37;
        raw[px + 1] = 99;
        raw[px + 2] = 235;
        raw[px + 3] = 255;
      }
    }
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, "ascii");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync(outPath, png);
}

const appPng = path.join(GANJING_DIR, "app.png");
if (!fs.existsSync(appPng)) {
  createPng512(appPng);
}

for (const reqFile of ["index.html", "manifest.json"]) {
  if (!fs.existsSync(path.join(GANJING_DIR, reqFile))) {
    throw new Error(`Thiếu file bắt buộc: ${reqFile}`);
  }
}

const files = fs.readdirSync(GANJING_DIR);
if (files.length > 100) throw new Error(`Quá 100 file (${files.length})`);
let totalBytes = 0;
for (const f of files) {
  if (f.startsWith(".") || f === "_sdk.js") {
    throw new Error(`File không hợp lệ trong gói Ganjing: ${f}`);
  }
  const st = fs.lstatSync(path.join(GANJING_DIR, f));
  if (st.isSymbolicLink()) throw new Error(`Không được chứa symlink: ${f}`);
  totalBytes += st.size;
}
if (totalBytes > 50 * 1024 * 1024) throw new Error("Vượt quá 50 MB sau giải nén");

fs.mkdirSync(DIST_DIR, { recursive: true });
if (fs.existsSync(ZIP_PATH)) fs.unlinkSync(ZIP_PATH);

execSync(
  `tar -a -c -f "${ZIP_PATH}" -C "${GANJING_DIR}" .`,
  { stdio: "inherit" }
);

const zipSize = fs.statSync(ZIP_PATH).size;
if (zipSize > 10 * 1024 * 1024) throw new Error(`ZIP vượt quá 10 MB (${zipSize} bytes)`);

console.log(`✅ Đóng gói thành công: ${ZIP_PATH}`);
console.log(`   - Số file: ${files.length} (tối đa 100)`);
console.log(`   - Dung lượng giải nén: ${(totalBytes / 1024).toFixed(1)} KB (tối đa 50 MB)`);
console.log(`   - Dung lượng ZIP: ${(zipSize / 1024).toFixed(1)} KB (tối đa 10 MB)`);
