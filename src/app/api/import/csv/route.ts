import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { parseBankCsv } from "@/lib/csv";
import { fxToEur, toEurMinor } from "@/lib/money";
import { categoryInFamily, isReasonableISODate, LIMITS } from "@/lib/validation";

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_ROWS = 5000;

/**
 * Import sao kê CSV.
 * multipart/form-data:
 *  - file: File (tối đa 2 MB, 5.000 dòng)
 *  - accountId: string
 *  - preview: "1" để chỉ xem trước
 *  - invertSign: "1" nếu ngân hàng xuất chi tiêu là số dương
 *  - categoryId?: string
 *  - keepDuplicates: "1" để giữ các dòng giống hệt nhau (ví dụ hai lần mua cùng số tiền)
 */
export async function POST(req: NextRequest) {
  const auth = await getAuth();
  if (!auth) return unauthorized();

  try {
    const form = await req.formData();
    const file = form.get("file");
    const accountId = String(form.get("accountId") ?? "");
    const preview = String(form.get("preview") ?? "") === "1";
    const invertSign = String(form.get("invertSign") ?? "") === "1";
    const keepDuplicates = String(form.get("keepDuplicates") ?? "") === "1";
    const categoryIdRaw = form.get("categoryId") ? String(form.get("categoryId")) : null;

    if (!(file instanceof File)) return badRequest("Thiếu file CSV");
    if (!accountId) return badRequest("Chọn ví cần import");
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { success: false, error: "Tệp CSV quá lớn (tối đa 2 MB). Hãy chia nhỏ sao kê." },
        { status: 413 }
      );
    }

    const account = await prisma.account.findFirst({
      where: { id: accountId, familyId: auth.family.id, archivedAt: null },
    });
    if (!account) return notFound("Không tìm thấy ví");

    let category = null;
    if (categoryIdRaw) {
      category = await categoryInFamily(auth.family.id, categoryIdRaw);
      if (!category) return badRequest("Danh mục không thuộc nhà này");
    }

    const buffer = await file.arrayBuffer();
    const parsed = parseBankCsv(buffer, account.currency);
    if (parsed.rows.length > MAX_ROWS) {
      return badRequest(`Tệp có quá nhiều dòng (${parsed.rows.length}). Tối đa ${MAX_ROWS} dòng mỗi lần.`);
    }

    const skipped = [...parsed.skipped];
    let currencyMismatches = 0;
    const usable: {
      date: string;
      description: string;
      signedMinor: number;
      currency: string;
      type: "INCOME" | "EXPENSE";
      amountMinor: number;
    }[] = [];

    parsed.rows.forEach((row, index) => {
      const signedMinor = invertSign ? -row.amountMinor : row.amountMinor;
      if (signedMinor === 0) {
        skipped.push({ line: index + 1, reason: "Số tiền bằng 0" });
        return;
      }
      if (!isReasonableISODate(row.date)) {
        skipped.push({ line: index + 1, reason: `Ngày không hợp lệ: ${row.date}` });
        return;
      }
      const currency = row.currency ?? account.currency;
      if (currency !== account.currency) {
        currencyMismatches++;
        skipped.push({
          line: index + 1,
          reason: `Tiền tệ ${currency} khác tiền tệ ví ${account.currency} — bỏ qua dòng này`,
        });
        return;
      }
      usable.push({
        date: row.date,
        description: row.description.slice(0, LIMITS.title),
        signedMinor,
        currency,
        type: signedMinor > 0 ? "INCOME" : "EXPENSE",
        amountMinor: Math.abs(signedMinor),
      });
    });

    if (usable.length === 0) {
      return NextResponse.json({
        success: false,
        error: "Không đọc được dòng giao dịch nào hợp lệ. Kiểm tra định dạng và tiền tệ của file.",
        data: {
          skipped: skipped.slice(0, 10),
          headerFound: parsed.headerFound,
          currencyMismatches,
        },
      });
    }

    // Khoá chống trùng: ngày | số tiền | mô tả. Khi người dùng chọn giữ dòng
    // giống hệt, thêm số thứ tự để hai giao dịch thật không nuốt nhau.
    const baseKey = (row: (typeof usable)[number]) =>
      createHash("sha256")
        .update(`${account.id}|${row.date}|${row.signedMinor}|${row.description.toLowerCase().trim()}`)
        .digest("hex")
        .slice(0, 40);

    const seen = new Map<string, number>();
    const kept: { row: (typeof usable)[number]; externalKey: string }[] = [];
    let duplicatesInFile = 0;

    for (const row of usable) {
      const base = baseKey(row);
      const occurrence = seen.get(base) ?? 0;
      seen.set(base, occurrence + 1);
      if (occurrence > 0 && !keepDuplicates) {
        duplicatesInFile++;
        continue;
      }
      kept.push({
        row,
        externalKey: keepDuplicates ? `${base}:${occurrence}` : base,
      });
    }

    if (preview) {
      const existing = await prisma.transaction.findMany({
        where: { familyId: auth.family.id, externalKey: { in: kept.map((r) => r.externalKey) } },
        select: { externalKey: true },
      });
      const existingSet = new Set(existing.map((e) => e.externalKey));
      const fresh = kept.filter((r) => !existingSet.has(r.externalKey));

      return NextResponse.json({
        success: true,
        data: {
          preview: true,
          encoding: parsed.encoding,
          delimiter: parsed.delimiter,
          totalRows: parsed.rows.length,
          duplicates: duplicatesInFile + (kept.length - fresh.length),
          duplicatesInFile,
          duplicatesExisting: kept.length - fresh.length,
          currencyMismatches,
          newRows: fresh.length,
          skipped: skipped.slice(0, 20),
          sample: fresh.slice(0, 20).map(({ row }) => ({
            date: row.date,
            title: row.description,
            type: row.type,
            amount: row.amountMinor / 10 ** (row.currency === "VND" ? 0 : 2),
            currency: row.currency,
          })),
        },
      });
    }

    const batch = await prisma.importBatch.create({
      data: {
        familyId: auth.family.id,
        accountId: account.id,
        createdById: auth.user.id,
        fileName: file.name.slice(0, 120),
        rowCount: parsed.rows.length,
      },
    });

    const data = kept.map(({ row, externalKey }) => ({
      familyId: auth.family.id,
      title: row.description,
      type: row.type,
      amountMinor: row.amountMinor,
      currency: row.currency,
      fxToEur: fxToEur(row.currency, auth.family.eurVndRate),
      amountEurMinor: toEurMinor(row.amountMinor, row.currency, auth.family.eurVndRate),
      accountId: account.id,
      payerId: auth.user.id,
      expectedDate: row.date,
      actualDate: row.date,
      status: "COMPLETED",
      categoryId: category && category.type === row.type ? category.id : null,
      externalKey,
      notes: "Import sao kê",
      importBatchId: batch.id,
    }));

    // createMany + skipDuplicates để bỏ qua giao dịch đã import trước đó.
    const result = await prisma.transaction.createMany({ data, skipDuplicates: true });

    await prisma.importBatch.update({
      where: { id: batch.id },
      data: {
        importedCount: result.count,
        skippedCount: parsed.rows.length - result.count,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        batchId: batch.id,
        totalRows: parsed.rows.length,
        imported: result.count,
        duplicates: duplicatesInFile + (kept.length - result.count),
        currencyMismatches,
        skipped: skipped.length,
      },
    });
  } catch (error) {
    return serverError("Lỗi import CSV", error);
  }
}
