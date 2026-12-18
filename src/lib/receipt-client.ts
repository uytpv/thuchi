// Đọc file hóa đơn ngay trên trình duyệt của người dùng.
// CSV đọc trực tiếp, PDF trích lớp chữ bằng pdf.js, ảnh OCR bằng Tesseract.js.
// Các thư viện được tải lười từ CDN khi người dùng thực sự chọn file; ảnh không rời thiết bị.

import {
  mergeReceiptParseResults,
  parseReceiptCsv,
  parseReceiptText,
  type ReceiptParseResult,
} from "./receipt-parser";

export type ReceiptSourceType = "IMAGE" | "PDF" | "CSV" | "MANUAL";

export class ReceiptCancelledError extends Error {
  constructor() {
    super("Đã hủy đọc file.");
    this.name = "ReceiptCancelledError";
  }
}

export type ReceiptReadController = {
  cancelled: boolean;
  cancel?: () => void;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGES = 4;

export function classifyReceiptFile(file: File): ReceiptSourceType | null {
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  if (
    ["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type) ||
    /\.(jpe?g|png|webp)$/.test(name)
  ) {
    return "IMAGE";
  }
  if (type === "application/pdf" || name.endsWith(".pdf")) return "PDF";
  if (
    type === "text/csv" ||
    type === "application/vnd.ms-excel" ||
    name.endsWith(".csv")
  ) {
    return "CSV";
  }
  return null;
}

export function validateReceiptFiles(files: File[]): string | null {
  if (files.length === 0) return "Chưa chọn file nào.";
  if (files.length > MAX_IMAGES) {
    return `Mỗi lần chỉ đọc tối đa ${MAX_IMAGES} ảnh của cùng một bill.`;
  }
  const types = files.map(classifyReceiptFile);
  if (types.some((type) => !type)) {
    return "Chỉ nhận ảnh JPG/PNG/WEBP, PDF hoặc CSV.";
  }
  if (files.length > 1 && types.some((type) => type !== "IMAGE")) {
    return "Chỉ có thể chọn nhiều ảnh cho cùng một bill. PDF hoặc CSV chọn từng file một.";
  }
  if (files.some((file) => file.size === 0)) {
    return "File rỗng, không đọc được.";
  }
  if (files.some((file) => file.size > MAX_FILE_BYTES)) {
    return "Mỗi file tối đa 10 MB.";
  }
  return null;
}

const scriptPromises = new Map<string, Promise<void>>();

function loadScript(src: string): Promise<void> {
  const cached = scriptPromises.get(src);
  if (cached) return cached;

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-thuchi-lib="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "1") {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Không tải được thư viện đọc file.")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.thuchiLib = src;
    script.onload = () => {
      script.dataset.loaded = "1";
      resolve();
    };
    script.onerror = () => {
      scriptPromises.delete(src);
      script.remove();
      reject(new Error("Không tải được thư viện đọc file. Hãy kiểm tra kết nối mạng."));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(src, promise);
  return promise;
}

// ---------------------------------------------------------------------------
// PDF: trích lớp chữ bằng pdf.js (tải lười)
// ---------------------------------------------------------------------------

type PdfTextItem = {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
  width?: number;
};
type PdfViewport = { width: number; height: number };
type PdfPage = {
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
  getViewport: (params: { scale: number }) => PdfViewport;
  render: (params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: unknown;
  }) => { promise: Promise<void>; cancel?: () => void };
};
type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy?: () => Promise<void>;
};
type PdfJsGlobal = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (source: { data: Uint8Array }) => { promise: Promise<PdfDocument> };
};

const PDFJS_VERSION = "3.11.174";
const PDFJS_BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build`;
const PDFJS_SCRIPT = `${PDFJS_BASE}/pdf.min.js`;
const PDFJS_WORKER = `${PDFJS_BASE}/pdf.worker.min.js`;

async function withPdfDocument<T>(
  file: File,
  run: (pdf: PdfDocument) => Promise<T>
): Promise<T> {
  await loadScript(PDFJS_SCRIPT);
  const pdfjs = (window as unknown as { pdfjsLib?: PdfJsGlobal }).pdfjsLib;
  if (!pdfjs) throw new Error("Không tải được bộ đọc PDF.");
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  try {
    return await run(pdf);
  } finally {
    try {
      await pdf.destroy?.();
    } catch {
      // bỏ qua lỗi dọn tài liệu
    }
  }
}

/** Ghép các đoạn chữ cùng dòng theo tọa độ để giữ dòng tên món + thành tiền. */
function pageItemsToText(items: PdfTextItem[]): string {
  const positioned = items
    .filter((item) => typeof item.str === "string" && item.str.length > 0)
    .map((item) => ({
      str: item.str as string,
      x: item.transform?.[4] ?? 0,
      y: item.transform?.[5] ?? 0,
      width: item.width ?? 0,
      positioned: Array.isArray(item.transform),
      hasEOL: Boolean(item.hasEOL),
    }));
  if (positioned.length === 0) return "";

  if (!positioned.some((item) => item.positioned)) {
    let text = "";
    for (const item of positioned) {
      text += item.str;
      text += item.hasEOL ? "\n" : " ";
    }
    return text;
  }

  const sorted = [...positioned].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Array<{ y: number; parts: typeof positioned }> = [];
  for (const item of sorted) {
    const row = rows.find((candidate) => Math.abs(candidate.y - item.y) <= 3);
    if (row) row.parts.push(item);
    else rows.push({ y: item.y, parts: [item] });
  }

  return rows
    .map((row) => {
      const parts = row.parts.sort((a, b) => a.x - b.x);
      let line = "";
      let prevEnd: number | null = null;
      for (const part of parts) {
        const str = part.str.replace(/\s+/g, " ").trim();
        if (!str) continue;
        if (line && prevEnd !== null) {
          const gap = part.x - prevEnd;
          if (gap > 1) line += " ";
        }
        line += str;
        prevEnd = part.x + part.width;
      }
      return line.trim();
    })
    .filter(Boolean)
    .join("\n");
}

async function extractPdfText(file: File): Promise<string> {
  return withPdfDocument(file, async (pdf) => {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(pageItemsToText(content.items));
    }
    return pages.join("\n");
  });
}

async function renderPdfPagesToImages(
  file: File,
  onProgress: (message: string) => void,
  controller: ReceiptReadController
): Promise<File[]> {
  return withPdfDocument(file, async (pdf) => {
    const pageCount = Math.min(pdf.numPages, MAX_IMAGES);
    const images: File[] = [];
    for (let i = 1; i <= pageCount; i++) {
      if (controller.cancelled) throw new ReceiptCancelledError();
      onProgress(`PDF không có lớp chữ - đang chuẩn bị trang ${i}/${pageCount}…`);
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, Math.max(1, 2200 / Math.max(base.width, base.height, 1)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Trình duyệt không hỗ trợ vẽ PDF để đọc ảnh.");
      await page.render({ canvasContext: context, viewport }).promise;
      if (controller.cancelled) throw new ReceiptCancelledError();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (!blob) throw new Error("Không chuyển được trang PDF thành ảnh.");
      images.push(new File([blob], `bill-pdf-trang-${i}.png`, { type: "image/png" }));
      canvas.width = 0;
      canvas.height = 0;
    }
    return images;
  });
}

// ---------------------------------------------------------------------------
// Ảnh: OCR bằng Tesseract.js (tải lười)
// ---------------------------------------------------------------------------

type TesseractLoggerMessage = { status?: string; progress?: number };
type TesseractWorker = {
  recognize: (image: File | Blob | string) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<unknown>;
};
type TesseractGlobal = {
  createWorker: (
    langs: string,
    oem?: number,
    options?: { logger?: (message: TesseractLoggerMessage) => void }
  ) => Promise<TesseractWorker>;
};

const TESSERACT_SCRIPT = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

async function extractImageTexts(
  files: File[],
  onProgress: (message: string) => void,
  controller: ReceiptReadController
): Promise<string[]> {
  onProgress("Đang tải bộ đọc ảnh…");
  await loadScript(TESSERACT_SCRIPT);
  if (controller.cancelled) throw new ReceiptCancelledError();
  const Tesseract = (window as unknown as { Tesseract?: TesseractGlobal }).Tesseract;
  if (!Tesseract) throw new Error("Không tải được bộ đọc ảnh.");

  let currentIndex = 0;
  const logger = (message: TesseractLoggerMessage) => {
    if (controller.cancelled) return;
    const status = message.status ?? "";
    const percent =
      typeof message.progress === "number" ? Math.round(message.progress * 100) : 0;
    if (status === "recognizing text") {
      onProgress(`Đang đọc ảnh ${currentIndex + 1}/${files.length}… ${percent}%`);
    } else if (status.includes("language")) {
      onProgress("Đang tải gói ngôn ngữ Phần Lan/Anh…");
    } else if (status.includes("initializing") || status.includes("loading tesseract")) {
      onProgress("Đang khởi động bộ đọc ảnh…");
    }
  };

  let worker: TesseractWorker | null = null;
  try {
    try {
      onProgress("Đang tải gói ngôn ngữ Phần Lan/Anh…");
      worker = await Tesseract.createWorker("fin+eng", 1, { logger });
    } catch {
      if (controller.cancelled) throw new ReceiptCancelledError();
      worker = await Tesseract.createWorker("eng", 1, { logger });
    }
    if (controller.cancelled) throw new ReceiptCancelledError();
    controller.cancel = () => {
      worker?.terminate().catch(() => undefined);
    };

    const texts: string[] = [];
    for (let i = 0; i < files.length; i++) {
      if (controller.cancelled) throw new ReceiptCancelledError();
      currentIndex = i;
      onProgress(`Đang đọc ảnh ${i + 1}/${files.length}…`);
      const result = await worker.recognize(files[i]);
      if (controller.cancelled) throw new ReceiptCancelledError();
      texts.push(result.data.text ?? "");
    }
    return texts;
  } catch (error) {
    if (controller.cancelled) throw new ReceiptCancelledError();
    throw error;
  } finally {
    controller.cancel = undefined;
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // worker có thể đã bị hủy khi người dùng bấm hủy
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Điểm vào chung
// ---------------------------------------------------------------------------

export async function readReceiptFiles(
  files: File[],
  currency: string,
  onProgress: (message: string) => void,
  controller: ReceiptReadController
): Promise<ReceiptParseResult & { sourceType: ReceiptSourceType }> {
  const validationError = validateReceiptFiles(files);
  if (validationError) throw new Error(validationError);

  const types = files.map(classifyReceiptFile);
  const sourceType = types[0] as ReceiptSourceType;

  if (sourceType === "CSV") {
    onProgress("Đang đọc CSV…");
    const text = await files[0].text();
    if (controller.cancelled) throw new ReceiptCancelledError();
    return { ...parseReceiptCsv(text, currency), sourceType };
  }

  if (sourceType === "PDF") {
    onProgress("Đang trích chữ từ PDF…");
    const text = await extractPdfText(files[0]);
    if (controller.cancelled) throw new ReceiptCancelledError();
    const parsed = parseReceiptText(text, currency);
    if (parsed.items.length > 0) {
      return { ...parsed, sourceType: "PDF" };
    }

    // PDF quét không có lớp chữ: vẽ trang thành ảnh rồi OCR ngay trên trình duyệt.
    onProgress("PDF không có lớp chữ, đang đọc bằng OCR trên thiết bị…");
    try {
      const images = await renderPdfPagesToImages(files[0], onProgress, controller);
      if (controller.cancelled) throw new ReceiptCancelledError();
      const ocrTexts = await extractImageTexts(images, onProgress, controller);
      onProgress("Đang phân tích hóa đơn…");
      const ocrParsed = mergeReceiptParseResults(
        ocrTexts.map((ocrText) => parseReceiptText(ocrText, currency))
      );
      if (ocrParsed.items.length > 0) {
        return { ...ocrParsed, sourceType: "PDF" };
      }
    } catch (error) {
      if (error instanceof ReceiptCancelledError || controller.cancelled) {
        throw new ReceiptCancelledError();
      }
      return {
        ...parsed,
        sourceType: "PDF",
        errors: [
          ...parsed.errors,
          `Không đọc được PDF bằng OCR trên thiết bị: ${
            error instanceof Error ? error.message : "lỗi không rõ"
          }`,
        ],
      };
    }
    return { ...parsed, sourceType: "PDF" };
  }

  const texts = await extractImageTexts(files, onProgress, controller);
  onProgress("Đang phân tích hóa đơn…");
  return {
    ...mergeReceiptParseResults(texts.map((text) => parseReceiptText(text, currency))),
    sourceType: "IMAGE",
  };
}
