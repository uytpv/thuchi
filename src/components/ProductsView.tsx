"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Receipt,
  ShoppingBasket,
  X,
} from "lucide-react";
import { getLocalTodayISO, formatDateDDMMYYYY } from "@/lib/schedule";
import { addDaysISO, addMonthsISO, isValidISODate, startOfMonthISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type QuantityTotal = { unit: string | null; quantity: number };

type Purchase = {
  receiptId: string;
  date: string;
  storeName: string | null;
  quantity: number | null;
  unit: string | null;
  unitPriceMinor: number | null;
  amountMinor: number;
  currency: string;
  transactionId: string;
  transactionTitle: string;
};

type ProductStat = {
  productId: string | null;
  name: string;
  currency: string;
  totalMinor: number;
  purchaseCount: number;
  quantities: QuantityTotal[];
  averageUnitPriceMinor: number | null;
  lastPurchasedAt: string | null;
  purchases: Purchase[];
};

type CurrencyTotal = { currency: string; totalMinor: number };

type StatsData = {
  from: string;
  to: string;
  products: ProductStat[];
  totals: {
    items: CurrencyTotal[];
    receipts: CurrencyTotal[];
    transactions: CurrencyTotal[];
  };
};

type PeriodPreset = "thisMonth" | "lastMonth" | "30days" | "custom";
type SortMode = "total" | "count" | "name" | "recent";

const PRESETS: Array<{ id: PeriodPreset; label: string }> = [
  { id: "thisMonth", label: "Tháng này" },
  { id: "lastMonth", label: "Tháng trước" },
  { id: "30days", label: "30 ngày" },
  { id: "custom", label: "Tùy chọn" },
];

function productKey(product: ProductStat): string {
  return `${product.productId ?? `raw:${product.name}`}|${product.currency}`;
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(value);
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value);
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "";
  const value = iso.slice(0, 10);
  return isValidISODate(value) ? formatDateDDMMYYYY(value) : value;
}

export const ProductsView: React.FC = () => {
  const [today] = useState(() => getLocalTodayISO());
  const [preset, setPreset] = useState<PeriodPreset>("thisMonth");
  const [customFrom, setCustomFrom] = useState(() => addDaysISO(getLocalTodayISO(), -29));
  const [customTo, setCustomTo] = useState(() => getLocalTodayISO());
  const [sortMode, setSortMode] = useState<SortMode>("total");

  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [renaming, setRenaming] = useState<{ productId: string; key: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState("");
  const [notice, setNotice] = useState("");

  const range = useMemo((): { from: string; to: string } | { error: string } => {
    if (preset === "thisMonth") {
      return { from: startOfMonthISO(today), to: today };
    }
    if (preset === "lastMonth") {
      return {
        from: startOfMonthISO(addMonthsISO(today, -1)),
        to: addDaysISO(startOfMonthISO(today), -1),
      };
    }
    if (preset === "30days") {
      return { from: addDaysISO(today, -29), to: today };
    }
    if (!isValidISODate(customFrom) || !isValidISODate(customTo)) {
      return { error: "Vui lòng chọn đủ ngày bắt đầu và ngày kết thúc." };
    }
    if (customFrom > customTo) {
      return { error: "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." };
    }
    return { from: customFrom, to: customTo };
  }, [preset, today, customFrom, customTo]);

  const from = "from" in range ? range.from : "";
  const to = "from" in range ? range.to : "";
  const rangeError = "error" in range ? range.error : "";

  const loadStats = useCallback(async () => {
    if (!from || !to) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/products/stats?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { cache: "no-store" }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(
          (json && typeof json.error === "string" && json.error) ||
            "Không tải được danh sách món đã mua."
        );
        return;
      }
      setData(json.data as StatsData);
    } catch {
      setError("Lỗi kết nối khi tải danh sách món đã mua.");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    if (!from || !to) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp dữ liệu theo khoảng ngày đã chọn
    void loadStats();
  }, [from, to, reloadNonce, loadStats]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const sortedProducts = useMemo(() => {
    const list = [...(data?.products ?? [])];
    list.sort((a, b) => {
      if (sortMode === "name") return a.name.localeCompare(b.name, "vi");
      if (sortMode === "count") {
        return b.purchaseCount - a.purchaseCount || b.totalMinor - a.totalMinor;
      }
      if (sortMode === "recent") {
        return (b.lastPurchasedAt ?? "").localeCompare(a.lastPurchasedAt ?? "");
      }
      return b.totalMinor - a.totalMinor;
    });
    return list;
  }, [data, sortMode]);

  const toggleExpanded = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startRename = (product: ProductStat) => {
    if (!product.productId) return;
    setRenaming({ productId: product.productId, key: productKey(product) });
    setRenameValue(product.name);
    setRenameError("");
    setNotice("");
  };

  const cancelRename = () => {
    setRenaming(null);
    setRenameValue("");
    setRenameError("");
  };

  const saveRename = async (productId: string) => {
    if (renameSaving) return;
    const name = renameValue.trim();
    if (!name) {
      setRenameError("Tên món không được để trống.");
      return;
    }
    if (name.length > 120) {
      setRenameError("Tên món quá dài (tối đa 120 ký tự).");
      return;
    }
    setRenameSaving(true);
    setRenameError("");
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setRenameError(
          (json && typeof json.error === "string" && json.error) || "Không đổi được tên món."
        );
        return;
      }
      const savedName = typeof json.data?.name === "string" ? json.data.name : name;
      setData((prev) =>
        prev
          ? {
              ...prev,
              products: prev.products.map((product) =>
                product.productId === productId ? { ...product, name: savedName } : product
              ),
            }
          : prev
      );
      setRenaming(null);
      setRenameValue("");
      setNotice(`Đã đổi tên hiển thị thành "${savedName}".`);
    } catch {
      setRenameError("Lỗi kết nối khi đổi tên món.");
    } finally {
      setRenameSaving(false);
    }
  };

  const totals = data?.totals;
  const transactionByCurrency = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of totals?.transactions ?? []) map.set(entry.currency, entry.totalMinor);
    return map;
  }, [totals]);

  const summaryCurrencies = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const list of [totals?.items ?? [], totals?.transactions ?? [], totals?.receipts ?? []]) {
      for (const entry of list) {
        if (!seen.has(entry.currency)) {
          seen.add(entry.currency);
          out.push(entry.currency);
        }
      }
    }
    return out;
  }, [totals]);

  const itemsTotalFor = (currency: string) =>
    totals?.items.find((entry) => entry.currency === currency)?.totalMinor ?? 0;
  const receiptsTotalFor = (currency: string) =>
    totals?.receipts.find((entry) => entry.currency === currency)?.totalMinor ?? 0;
  const transactionsTotalFor = (currency: string) => transactionByCurrency.get(currency) ?? 0;

  const hasAnyReceipt = (totals?.receipts.length ?? 0) > 0;

  return (
    <div className="space-y-5">
      {/* BỘ LỌC KHOẢNG THỜI GIAN */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Xem món đã mua trong
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESETS.map((item) => {
                const active = preset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPreset(item.id)}
                    className={`min-h-11 whitespace-nowrap rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors sm:min-h-10 sm:text-xs ${
                      active
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <Calendar className="h-4 w-4" />
              {from && to
                ? `${formatShortDate(from)} – ${formatShortDate(to)}`
                : "Chọn khoảng ngày để xem"}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {preset === "custom" && (
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label
                    htmlFor="products-from"
                    className="mb-1 block text-xs font-semibold text-zinc-500 dark:text-zinc-400"
                  >
                    Từ ngày
                  </label>
                  <input
                    id="products-from"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="min-h-11 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 sm:min-h-10 sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="products-to"
                    className="mb-1 block text-xs font-semibold text-zinc-500 dark:text-zinc-400"
                  >
                    Đến ngày
                  </label>
                  <input
                    id="products-to"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="min-h-11 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 sm:min-h-10 sm:text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="products-sort"
                className="mb-1 block text-xs font-semibold text-zinc-500 dark:text-zinc-400"
              >
                Sắp xếp
              </label>
              <select
                id="products-sort"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-base font-semibold text-zinc-700 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 sm:min-h-10 sm:text-sm"
              >
                <option value="total">Tổng tiền (cao → thấp)</option>
                <option value="count">Số lần mua</option>
                <option value="name">Tên món (A → Z)</option>
                <option value="recent">Mới mua gần đây</option>
              </select>
            </div>
          </div>
        </div>

        {rangeError && (
          <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {rangeError}
          </p>
        )}
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <p>{notice}</p>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Đóng thông báo"
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TÓM TẮT TỔNG TIỀN & TỶ LỆ SO VỚI CHI ĐI CHỢ */}
      {!rangeError && data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-600 to-indigo-700 p-4 text-white shadow-md shadow-blue-500/15 sm:p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-100">
              <ShoppingBasket className="h-4 w-4" />
              Tổng tiền món cùng kỳ
            </p>
            {summaryCurrencies.length === 0 ? (
              <p className="mt-2 text-2xl font-black">—</p>
            ) : (
              <div className="mt-2 space-y-1">
                {summaryCurrencies.map((currency) => (
                  <p key={currency} className="text-2xl font-black tracking-tight">
                    {formatMoney(itemsTotalFor(currency), currency)}
                  </p>
                ))}
              </div>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-blue-100">
              {summaryCurrencies.length === 0
                ? "Chưa có bill nào trong khoảng này."
                : `Tổng cộng ${data.products.length} món trong kỳ đã chọn.`}
            </p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <Receipt className="h-4 w-4" />
              Tổng chi đi chợ (giao dịch có bill)
            </p>
            {summaryCurrencies.length === 0 ? (
              <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-zinc-50">—</p>
            ) : (
              <div className="mt-2 space-y-1">
                {summaryCurrencies.map((currency) => (
                  <p
                    key={currency}
                    className="text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50"
                  >
                    {formatMoney(transactionsTotalFor(currency), currency)}
                  </p>
                ))}
              </div>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Cộng số tiền giao dịch chi đã hoàn thành có chi tiết bill trong cùng khoảng ngày.
            </p>
          </div>

          <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Tỷ lệ so với tổng chi đi chợ
            </p>
            {!hasAnyReceipt ? (
              <p className="mt-2 text-lg font-bold text-zinc-500 dark:text-zinc-400">
                Chưa có bill nào trong kỳ
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {summaryCurrencies.map((currency) => {
                  const txTotal = transactionsTotalFor(currency);
                  const itemsTotal = itemsTotalFor(currency);
                  const receiptTotal = receiptsTotalFor(currency);
                  const percent = txTotal > 0 ? (itemsTotal / txTotal) * 100 : null;
                  return (
                    <div key={currency}>
                      <p className="text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
                        {percent !== null ? `${formatPercent(percent)}%` : "—"}
                      </p>
                      {receiptTotal !== itemsTotal && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Tổng các bill: {formatMoney(receiptTotal, currency)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Tổng tiền món chia cho tổng chi đi chợ cùng kỳ; lệch nhỏ nếu bill không khớp đúng số
              tiền giao dịch.
            </p>
          </div>
        </div>
      )}

      {/* DANH SÁCH MÓN */}
      <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
              <ShoppingBasket className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              Món đã mua{data ? ` (${data.products.length})` : ""}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Bấm vào món để xem các lần mua; bấm bút chì để đổi tên hiển thị.
            </p>
          </div>
          {loading && (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang tải…
            </span>
          )}
        </div>

        {rangeError ? (
          <div className="p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Chọn khoảng ngày hợp lệ để xem món đã mua.
          </div>
        ) : loading && !data ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
            <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
              Đang tổng hợp món đã mua…
            </p>
          </div>
        ) : error ? (
          <div className="p-4 sm:p-5">
            <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="min-h-11 shrink-0 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-900 dark:text-red-300"
              >
                Thử lại
              </button>
            </div>
          </div>
        ) : sortedProducts.length === 0 ? (
          <div className="px-4 py-12 text-center sm:px-6">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              <Receipt className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Chưa có món nào trong khoảng này
            </p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Mở một giao dịch chi đã hoàn thành trong &quot;Sổ giao dịch&quot; và bấm &quot;Chi
              tiết bill&quot; để tải hóa đơn hoặc nhập tay từng món.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {sortedProducts.map((product) => {
              const key = productKey(product);
              const isOpen = expanded.has(key);
              const isRenaming = renaming?.key === key;
              const quantityLabel = product.quantities
                .map(
                  (entry) =>
                    `${formatQuantity(entry.quantity)}${entry.unit ? ` ${entry.unit}` : ""}`
                )
                .join(" · ");

              return (
                <div key={key} className="bg-white dark:bg-zinc-900">
                  <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <label htmlFor={`rename-product-${product.productId}`} className="sr-only">
                              Tên hiển thị mới
                            </label>
                            <input
                              id={`rename-product-${product.productId}`}
                              type="text"
                              value={renameValue}
                              maxLength={120}
                              autoFocus
                              disabled={renameSaving}
                              onChange={(e) => {
                                setRenameValue(e.target.value);
                                setRenameError("");
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void saveRename(product.productId as string);
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  cancelRename();
                                }
                              }}
                              className="min-h-11 w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-base font-semibold text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-blue-800 dark:bg-zinc-900 dark:text-zinc-50 sm:min-h-10 sm:max-w-sm sm:text-sm"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void saveRename(product.productId as string)}
                                disabled={renameSaving}
                                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50 sm:min-h-10 sm:text-xs"
                              >
                                {renameSaving ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={cancelRename}
                                disabled={renameSaving}
                                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-200 px-3 py-2 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:min-h-10 sm:text-xs"
                              >
                                Hủy
                              </button>
                            </div>
                          </div>
                          {renameError && (
                            <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                              {renameError}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleExpanded(key)}
                            aria-expanded={isOpen}
                            className="-my-1.5 inline-flex min-h-11 items-center break-words py-1.5 text-left text-base font-bold text-zinc-900 hover:text-blue-700 dark:text-zinc-50 dark:hover:text-blue-300 sm:text-sm"
                          >
                            {product.name}
                          </button>
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {product.currency}
                          </span>
                          {product.productId && (
                            <button
                              type="button"
                              onClick={() => startRename(product)}
                              title="Đổi tên hiển thị món"
                              aria-label={`Đổi tên hiển thị ${product.name}`}
                              className="-my-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        <span>
                          {product.purchaseCount} lần mua
                        </span>
                        {quantityLabel && <span>Tổng SL: {quantityLabel}</span>}
                        {product.lastPurchasedAt && (
                          <span>Gần nhất: {formatShortDate(product.lastPurchasedAt)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <span className="text-right text-sm font-black text-zinc-900 dark:text-zinc-50 sm:text-base">
                        {formatMoney(product.totalMinor, product.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleExpanded(key)}
                        aria-expanded={isOpen}
                        aria-label={`Xem ${product.purchaseCount} lần mua của ${product.name}`}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-sm font-semibold text-zinc-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-blue-900 dark:hover:bg-blue-950/40 dark:hover:text-blue-300 sm:min-h-10 sm:text-xs"
                      >
                        {isOpen ? (
                          <>
                            Ẩn
                            <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            {product.purchaseCount} lần mua
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t border-zinc-100 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/30 sm:px-5">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                        Các lần mua
                      </p>
                      {product.purchases.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Không có dữ liệu lần mua.
                        </p>
                      ) : (
                        <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                          {product.purchases.map((purchase, purchaseIndex) => (
                            <li
                              key={`${purchase.receiptId}-${purchase.date}-${purchase.amountMinor}-${purchase.transactionId}-${purchaseIndex}`}
                              className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-zinc-800 dark:text-zinc-100">
                                  {formatShortDate(purchase.date)}
                                  {purchase.storeName ? ` · ${purchase.storeName}` : ""}
                                </p>
                                <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                                  {purchase.transactionTitle}
                                  {purchase.quantity !== null
                                    ? ` · SL ${formatQuantity(purchase.quantity)}${
                                        purchase.unit ? ` ${purchase.unit}` : ""
                                      }`
                                    : ""}
                                  {purchase.unitPriceMinor !== null
                                    ? ` · Đơn giá ${formatMoney(
                                        purchase.unitPriceMinor,
                                        purchase.currency
                                      )}`
                                    : ""}
                                </p>
                              </div>
                              <span className="shrink-0 font-bold text-zinc-900 dark:text-zinc-50">
                                {formatMoney(purchase.amountMinor, purchase.currency)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
