import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { badRequest, getAuth, notFound, serverError, unauthorized } from "@/lib/api";
import { parseBankCsv } from "@/lib/csv";
import { fxToEur, toEurMinor } from "@/lib/money";

/**
 * Import sao kê CSV.
 * multipart/form-data:
 *  - file: File
 *  - accountId: string
 *  - preview: "1" để chỉ xem trước
 *  - invertSign: "1" nếu ngân hàng xuất chi tiêu là số dương
 *  - categoryId?: string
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
    const categoryId = form.get("categoryId") ? String(form.get("categoryId")) : null;

    if (!(file instanceof File)) return badRequest("Thiếu file CSV");
    if (!accountId) return badRequest("Chọn ví cần import");

    const account = await prisma.account.findFirst({
      where: { id: accountId, familyId: auth.family.id, archivedAt: null },
    });
    if (!account) return notFound("Không tìm thấy ví");

    const buffer = await file.arrayBuffer();
    const parsed = parseBankCsv(buffer, account.currency);

    if (parsed.rows.length === 0) {
      return NextResponse.json({
        success: false,
        error: "Không đọc được dòng giao dịch nào. Kiểm tra lại định dạng file.",
        data: { skipped: parsed.skipped.slice(0, 10), headerFound: parsed.headerFound },
      });
    }

    const prepared = parsed.rows.map((row) => {
      const signedMinor = invertSign ? -row.amountMinor : row.amountMinor;
      const type = signedMinor > 0 ? "INCOME" : "EXPENSE";
      const amountMinor = Math.abs(signedMinor);
      const currency = row.currency ?? account.currency;
      const externalKey = createHash("sha256")
        .update(`${account.id}|${row.date}|${signedMinor}|${row.description.toLowerCase().trim()}`)
        .digest("hex")
        .slice(0, 40);

      return {
        familyId: auth.family.id,
        title: row.description.slice(0, 160),
        type,
        amountMinor,
        currency,
        fxToEur: fxToEur(currency, auth.family.eurVndRate),
        amountEurMinor: toEurMinor(amountMinor, currency, auth.family.eurVndRate),
        accountId: account.id,
        payerId: auth.user.id,
        expectedDate: row.date,
        actualDate: row.date,
        status: "COMPLETED",
        categoryId,
        externalKey,
        notes: "Import sao kê",
      };
    });

    // Loại bỏ trùng trong chính file
    const seen = new Set<string>();
    const unique = prepared.filter((row) => {
      if (seen.has(row.externalKey)) return false;
      seen.add(row.externalKey);
      return true;
    });

    if (preview) {
      const existing = await prisma.transaction.findMany({
        where: { familyId: auth.family.id, externalKey: { in: unique.map((r) => r.externalKey) } },
        select: { externalKey: true },
      });
      const existingSet = new Set(existing.map((e) => e.externalKey));
      const fresh = unique.filter((r) => !existingSet.has(r.externalKey));

      return NextResponse.json({
        success: true,
        data: {
          preview: true,
          encoding: parsed.encoding,
          delimiter: parsed.delimiter,
          totalRows: parsed.rows.length,
          duplicates: unique.length - fresh.length,
          newRows: fresh.length,
          skipped: parsed.skipped.slice(0, 20),
          sample: fresh.slice(0, 20).map((r) => ({
            date: r.expectedDate,
            title: r.title,
            type: r.type,
            amount: r.amountMinor / 10 ** (r.currency === "VND" ? 0 : 2),
            currency: r.currency,
          })),
        },
      });
    }

    const batch = await prisma.importBatch.create({
      data: {
        familyId: auth.family.id,
        accountId: account.id,
        createdById: auth.user.id,
        fileName: file.name,
        rowCount: parsed.rows.length,
      },
    });

    // createMany + skipDuplicates để bỏ qua giao dịch đã import trước đó
    const result = await prisma.transaction.createMany({
      data: unique.map((row) => ({ ...row, importBatchId: batch.id })),
      skipDuplicates: true,
    });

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
        duplicates: unique.length - result.count,
        skipped: parsed.skipped.length,
      },
    });
  } catch (error) {
    return serverError("Lỗi import CSV", error);
  }
}
