"use client";

import React, { useState } from "react";
import { Upload, X, FileText, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useEscapeClose } from "@/lib/use-escape-close";

interface Account {
  id: string;
  name: string;
  currency: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  onSuccess: () => void;
}

type Preview = {
  encoding: string;
  delimiter: string;
  totalRows: number;
  duplicates: number;
  newRows: number;
  currencyMismatches?: number;
  skipped: { line: number; reason: string }[];
  sample: { date: string; title: string; type: string; amount: number; currency: string }[];
};

const money = (amount: number, currency: string) =>
  new Intl.NumberFormat(currency === "VND" ? "vi-VN" : "fi-FI", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "VND" ? 0 : 2,
  }).format(amount);

export const ImportCsvModal: React.FC<Props> = ({ isOpen, onClose, accounts, onSuccess }) => {
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState("");
  const [invertSign, setInvertSign] = useState(false);
  const [keepDuplicates, setKeepDuplicates] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ imported: number; duplicates: number } | null>(null);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setError("");
    setDone(null);
    setInvertSign(false);
    setKeepDuplicates(false);
  };

  const close = () => {
    if (loading) return;
    reset();
    onClose();
  };

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(isOpen, close, loading);

  if (!isOpen) return null;

  const send = async (mode: "preview" | "import") => {
    if (!file || !accountId) {
      setError("Chọn ví và file CSV trước");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("accountId", accountId);
      if (invertSign) form.append("invertSign", "1");
      if (keepDuplicates) form.append("keepDuplicates", "1");
      if (mode === "preview") form.append("preview", "1");

      const res = await fetch("/api/import/csv", { method: "POST", body: form });
      const data = await res.json();

      if (!data.success) {
        setError(data.error || "Không đọc được file");
        setPreview(null);
        return;
      }

      if (mode === "preview") {
        setPreview(data.data as Preview);
      } else {
        setDone({ imported: data.data.imported, duplicates: data.data.duplicates });
        onSuccess();
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/70 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={loading ? undefined : close}
      role="dialog"
      aria-modal="true"
      aria-label="Nhập sao kê CSV"
    >
      <div
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-bold text-zinc-900 dark:text-zinc-50">
              <Upload className="h-5 w-5 shrink-0 text-blue-500" /> Nhập sao kê CSV
            </h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Hỗ trợ S-Pankki, Holvi, ACB… Tự nhận diện dấu phân cách và định dạng ngày/tiền.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={loading}
            aria-label="Đóng"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!done && (
          <div className="mt-4 space-y-3 sm:mt-5">
            <label className="block min-h-24 cursor-pointer rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:border-zinc-700 dark:bg-zinc-800/50 dark:hover:border-blue-700 dark:hover:bg-blue-950/20">
              <FileText className="mx-auto h-6 w-6 text-zinc-400" />
              <span className="mt-1 block break-all text-sm font-semibold text-zinc-700 dark:text-zinc-200">
                {file ? file.name : "Chọn file .csv từ sao kê ngân hàng"}
              </span>
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setPreview(null);
                  setError("");
                }}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                <span className="mb-0.5 block text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Ví nhận giao dịch
                </span>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="min-h-11 w-full bg-transparent text-base outline-none dark:text-zinc-100 sm:text-sm"
                >
                  <option value="">— Chọn ví —</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-sm dark:border-zinc-700 dark:bg-zinc-800/60">
                <input
                  type="checkbox"
                  checked={invertSign}
                  onChange={(e) => {
                    setInvertSign(e.target.checked);
                    setPreview(null);
                  }}
                  className="h-5 w-5 shrink-0 accent-blue-600"
                />
                Đảo dấu (ngân hàng ghi chi tiêu là số dương)
              </label>
            </div>

            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-sm dark:border-zinc-700 dark:bg-zinc-800/60">
              <input
                type="checkbox"
                checked={keepDuplicates}
                onChange={(e) => {
                  setKeepDuplicates(e.target.checked);
                  setPreview(null);
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-blue-600"
              />
              <span>
                Giữ các dòng giống hệt nhau (cùng ngày, số tiền, mô tả)
                <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">
                  Bật khi bạn thật sự có hai giao dịch trùng khớp — mặc định app bỏ dòng trùng để
                  tránh nhập lại cùng một khoản.
                </span>
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            {preview && (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <div className="grid grid-cols-3 gap-2 border-b border-zinc-100 p-3 text-center dark:border-zinc-800">
                  <div>
                    <p className="text-xs uppercase text-zinc-500 dark:text-zinc-400">Đọc được</p>
                    <p className="text-base font-bold">{preview.totalRows}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase text-zinc-500 dark:text-zinc-400">Mới</p>
                    <p className="text-base font-bold text-emerald-600">{preview.newRows}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase text-zinc-500 dark:text-zinc-400">Đã có</p>
                    <p className="text-base font-bold text-zinc-500">{preview.duplicates}</p>
                  </div>
                </div>
                <div className="max-h-40 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
                  {preview.sample.map((row, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{row.title}</p>
                        <p className="text-xs text-zinc-500">{row.date}</p>
                      </div>
                      <span
                        className={
                          row.type === "INCOME"
                            ? "shrink-0 font-semibold text-emerald-600"
                            : "shrink-0 font-semibold text-red-600"
                        }
                      >
                        {row.type === "INCOME" ? "+" : "−"}
                        {money(row.amount, row.currency)}
                      </span>
                    </div>
                  ))}
                  {preview.sample.length === 0 && (
                    <p className="p-3 text-sm text-zinc-500">Không có dòng mới để nhập.</p>
                  )}
                </div>
                {preview.skipped.length > 0 && (
                  <p className="border-t border-zinc-100 p-2.5 text-xs text-amber-600 dark:border-zinc-800">
                    Bỏ qua {preview.skipped.length} dòng không đọc được.
                  </p>
                )}
                {(preview.currencyMismatches ?? 0) > 0 && (
                  <p className="border-t border-zinc-100 p-2.5 text-xs text-amber-600 dark:border-zinc-800">
                    {preview.currencyMismatches} dòng ghi tiền tệ khác ví đã chọn — không nhập để
                    tránh sai số dư.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={() => send("preview")}
                disabled={loading}
                className="min-h-12 flex-1 rounded-2xl border border-zinc-200 py-2.5 text-base font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:min-h-11 sm:text-sm"
              >
                {loading && !preview ? "Đang đọc…" : "Xem trước"}
              </button>
              <button
                type="button"
                onClick={() => send("import")}
                disabled={loading || !preview}
                className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-blue-600 py-2.5 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-50 sm:min-h-11 sm:text-sm"
              >
                {loading && preview ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Nhập {preview ? `${preview.newRows} giao dịch` : ""}
              </button>
            </div>
          </div>
        )}

        {done && (
          <div className="mt-5 rounded-2xl bg-emerald-50 p-5 text-center dark:bg-emerald-950/30">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
            <p className="mt-2 text-base font-bold text-emerald-900 dark:text-emerald-200">
              Đã nhập {done.imported} giao dịch
            </p>
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              {done.duplicates} giao dịch trùng đã được bỏ qua.
            </p>
            <button
              type="button"
              onClick={close}
              className="mt-4 min-h-12 rounded-xl bg-emerald-600 px-6 py-2.5 text-base font-bold text-white hover:bg-emerald-700 sm:min-h-11 sm:text-sm"
            >
              Xong
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
