import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const GANJING_DIR = path.join(ROOT, "ganjing");
const DIST_DIR = path.join(ROOT, "dist");
const ZIP_PATH = path.join(DIST_DIR, "thu-chi-ganjing.zip");

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const compressed = zlib.deflateRawSync(data);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

for (const reqFile of ["index.html", "manifest.json"]) {
  if (!fs.existsSync(path.join(GANJING_DIR, reqFile))) {
    throw new Error(`Thiếu file bắt buộc: ${reqFile}`);
  }
}

const files = fs.readdirSync(GANJING_DIR);
if (files.length > 100) throw new Error(`Quá 100 file (${files.length})`);

const entries = [];
let totalBytes = 0;
for (const f of files) {
  if (f.startsWith(".") || f === "_sdk.js") {
    throw new Error(`File không hợp lệ trong gói Ganjing: ${f}`);
  }
  const full = path.join(GANJING_DIR, f);
  const st = fs.lstatSync(full);
  if (st.isSymbolicLink()) throw new Error(`Không được chứa symlink: ${f}`);
  if (st.isDirectory()) throw new Error(`Không hỗ trợ thư mục chưa duyệt đệ quy: ${f}`);
  const data = fs.readFileSync(full);
  totalBytes += data.length;
  entries.push({ name: f, data });
}
if (totalBytes > 50 * 1024 * 1024) throw new Error("Vượt quá 50 MB sau giải nén");

fs.mkdirSync(DIST_DIR, { recursive: true });
const zipBuf = createZipBuffer(entries);
if (zipBuf.length > 10 * 1024 * 1024) throw new Error(`ZIP vượt quá 10 MB (${zipBuf.length} bytes)`);
if (zipBuf.readUInt32LE(0) !== 0x04034b50) throw new Error("ZIP header không hợp lệ");

fs.writeFileSync(ZIP_PATH, zipBuf);

console.log(`✅ Đóng gói ZIP chuẩn thành công: ${ZIP_PATH}`);
console.log(`   - Số file: ${files.length} (tối đa 100)`);
console.log(`   - Dung lượng giải nén: ${(totalBytes / 1024).toFixed(1)} KB (tối đa 50 MB)`);
console.log(`   - Dung lượng ZIP: ${(zipBuf.length / 1024).toFixed(1)} KB (tối đa 10 MB)`);
