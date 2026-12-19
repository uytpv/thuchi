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
import { ConfirmDialog } from "./ConfirmDialog";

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
  const [pendingRevoke, setPendingRevoke] = useState<TrustedDevice | null>(null);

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

  const handleRevoke = (device: TrustedDevice) => {
    setPendingRevoke(device);
  };

  const confirmRevoke = async () => {
    if (!pendingRevoke) return;
    const device = pendingRevoke;
    setBusyId(device.id);
    setError("");
    try {
      let res: Response;
      try {
        res = await fetch(`/api/auth/devices?id=${encodeURIComponent(device.id)}`, {
          method: "DELETE",
        });
      } catch {
        throw new Error("Không kết nối được máy chủ, vui lòng thử lại.");
      }
      let data: { success?: boolean; error?: string; data?: { loggedOut?: boolean } };
      try {
        data = await res.json();
      } catch {
        throw new Error("Máy chủ trả về dữ liệu không hợp lệ, vui lòng thử lại.");
      }
      if (!data.success) {
        throw new Error(data.error || "Không thu hồi được thiết bị");
      }
      if (data.data?.loggedOut) {
        window.location.replace("/");
        return;
      }
      await load();
    } finally {
      setBusyId("");
    }
  };

  const pendingIsCurrent = Boolean(pendingRevoke?.current);
  const pendingLabel = pendingRevoke?.label || "không tên";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-100">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Thiết bị đăng nhập 1 chạm
          </h3>
          <p className="mt-1 max-w-lg text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Những thiết bị này mở app là vào thẳng, không cần PIN. Mọi thành viên trong nhà đều thấy
            và thu hồi được — hãy thu hồi ngay nếu mất máy hoặc cho người khác mượn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          title="Tải lại danh sách"
          aria-label="Tải lại danh sách thiết bị"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {loading && devices.length === 0 ? (
        <div className="flex items-center gap-2 py-4 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải thiết bị…
        </div>
      ) : devices.length === 0 ? (
        <p className="rounded-xl bg-zinc-50 px-3 py-3 text-sm text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-400">
          Chưa có thiết bị nào được ghi nhớ. Khi đăng nhập, bật “Ghi nhớ thiết bị này 1 năm” để lần
          sau mở app vào thẳng, không cần PIN.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {devices.map((device) => (
            <li key={device.id} className="flex items-center gap-3 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {deviceIcon(device.label)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-zinc-800 dark:text-zinc-100">
                  {device.label || "Thiết bị"}
                  {device.current && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      Máy này
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {device.user.avatar || "🙂"} {device.user.name} · dùng gần nhất{" "}
                  {formatDateTime(device.lastUsedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRevoke(device)}
                disabled={busyId === device.id}
                className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                {busyId === device.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Thu hồi
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="mt-2 text-sm font-semibold text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={Boolean(pendingRevoke)}
        title={pendingIsCurrent ? "Thu hồi thiết bị này?" : `Thu hồi thiết bị "${pendingLabel}"?`}
        description={
          pendingIsCurrent
            ? "Máy này sẽ đăng xuất ngay và lần sau phải đăng nhập lại bằng link mời hoặc mã nhà + PIN."
            : "Thiết bị đó sẽ phải đăng nhập lại bằng link mời hoặc mã nhà + PIN."
        }
        confirmLabel="Thu hồi"
        tone="danger"
        onCancel={() => setPendingRevoke(null)}
        onConfirm={confirmRevoke}
      />
    </div>
  );
};
