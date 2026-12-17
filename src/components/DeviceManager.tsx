"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Laptop,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";

type TrustedDevice = {
  id: string;
  label: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
  user: { id: string; name: string; username: string; avatar?: string | null };
};

function formatDateTime(value: string) {
  try {
    return new Date(value).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

function deviceIcon(label: string | null) {
  if (/iPhone|iPad|Android/i.test(label ?? "")) return <Smartphone className="h-4 w-4" />;
  return <Laptop className="h-4 w-4" />;
}

/**
 * Danh sách thiết bị được phép vào thẳng không cần PIN.
 * Thu hồi thiết bị hiện tại = đăng xuất khỏi máy này.
 */
export const DeviceManager: React.FC = () => {
  const [devices, setDevices] = useState<TrustedDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/devices");
      const data = await res.json();
      if (data.success) setDevices(data.data);
      else setError(data.error || "Không tải được danh sách thiết bị");
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải danh sách thiết bị ban đầu từ API
    void load();
  }, [load]);

  const handleRevoke = async (device: TrustedDevice) => {
    const message = device.current
      ? "Thu hồi thiết bị NÀY?\n\nMáy này sẽ đăng xuất ngay và lần sau phải đăng nhập lại bằng link mời hoặc mã nhà + PIN."
      : `Thu hồi thiết bị "${device.label || "không tên"}"?\n\nThiết bị đó sẽ phải đăng nhập lại.`;
    if (!window.confirm(message)) return;

    setBusyId(device.id);
    setError("");
    try {
      const res = await fetch(`/api/auth/devices?id=${encodeURIComponent(device.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Không thu hồi được thiết bị");
        return;
      }
      if (data.data?.loggedOut) {
        window.location.replace("/");
        return;
      }
      await load();
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-100">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Thiết bị đăng nhập 1 chạm
          </h3>
          <p className="mt-1 max-w-lg text-xs text-zinc-500 dark:text-zinc-400">
            Những thiết bị này mở app là vào thẳng, không cần PIN. Mọi thành viên trong nhà đều thấy
            và thu hồi được — hãy thu hồi ngay nếu mất máy hoặc cho người khác mượn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          title="Tải lại danh sách"
          className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {loading && devices.length === 0 ? (
        <div className="flex items-center gap-2 py-4 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải thiết bị…
        </div>
      ) : devices.length === 0 ? (
        <p className="rounded-xl bg-zinc-50 px-3 py-3 text-xs text-zinc-500 dark:bg-zinc-800/60 dark:text-zinc-400">
          Chưa có thiết bị nào được ghi nhớ. Khi đăng nhập, bật “Ghi nhớ thiết bị này 1 năm” để lần
          sau mở app vào thẳng, không cần PIN.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {devices.map((device) => (
            <li key={device.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {deviceIcon(device.label)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                  {device.label || "Thiết bị"}
                  {device.current && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      Máy này
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-zinc-400">
                  {device.user.avatar || "🙂"} {device.user.name} · dùng gần nhất{" "}
                  {formatDateTime(device.lastUsedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRevoke(device)}
                disabled={busyId === device.id}
                className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                {busyId === device.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Thu hồi
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
};
