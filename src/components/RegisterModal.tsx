"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useEscapeClose } from "@/lib/use-escape-close";
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Home,
  Lock,
  Ticket,
  User,
  X,
} from "lucide-react";
import type { FamilyMember } from "./LoginModal";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: FamilyMember) => void;
  /** Mã beta đọc từ link mời tạo nhà (`?beta=` hoặc `#beta=`). */
  initialBetaCode?: string;
}

export const RegisterModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSuccess,
  initialBetaCode = "",
}) => {
  const [familyName, setFamilyName] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [betaCode, setBetaCode] = useState(initialBetaCode);
  const [showBeta, setShowBeta] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt lại bản nháp mỗi lần mở form
    setFamilyName("");
    setName("");
    setUsername("");
    setPin("");
    setPinConfirm("");
    setShowPin(false);
    setBetaCode(initialBetaCode);
    setShowBeta(false);
    setError("");
  }, [isOpen, initialBetaCode]);

  useEscapeClose(isOpen, onClose, loading);

  if (!isOpen) return null;

  const close = () => {
    if (loading) return;
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^\d{6,12}$/.test(pin)) {
      setError("PIN phải là 6–12 chữ số");
      return;
    }
    if (pin !== pinConfirm) {
      setError("Hai lần nhập PIN chưa giống nhau");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/families", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ familyName, name, username, pin, betaCode }),
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem("thuchi_last_username", data.data.user.username);
        onSuccess({
          id: data.data.user.id,
          username: data.data.user.username,
          name: data.data.user.name,
          role: data.data.user.role,
          family: data.data.family,
        });
      } else {
        setError(data.error || "Không tạo được nhà mới");
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/80 backdrop-blur-md sm:items-center sm:p-4"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Tạo nhà mới"
    >
      <div
        className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={close}
          disabled={loading}
          aria-label="Đóng"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-1 pr-12">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">Tạo nhà mới</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Bạn sẽ là chủ nhà. Sau đó mời người thân bằng link mời dùng một lần.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <Field icon={<Home className="h-4 w-4" />} label="Tên nhà">
            <input
              required
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="VD: Nhà Uy"
              maxLength={80}
              className="min-h-11 w-full bg-transparent text-base outline-none"
            />
          </Field>

          <Field icon={<User className="h-4 w-4" />} label="Tên của bạn">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Anh Uy"
              maxLength={80}
              className="min-h-11 w-full bg-transparent text-base outline-none"
            />
          </Field>

          <Field icon={<User className="h-4 w-4" />} label="Tên đăng nhập">
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20))}
              placeholder="uy"
              minLength={2}
              maxLength={20}
              className="min-h-11 w-full bg-transparent font-mono text-base outline-none"
            />
          </Field>
          <p className="-mt-1.5 px-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Chữ thường không dấu, số và dấu _; 2–20 ký tự. Dùng để đăng nhập khi không mở được
            link mời.
          </p>

          <Field icon={<Lock className="h-4 w-4" />} label="PIN (6–12 chữ số)">
            <div className="flex items-center gap-2">
              <input
                required
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                autoComplete="new-password"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
                placeholder="••••••"
                minLength={6}
                maxLength={12}
                className="min-h-11 w-full bg-transparent font-mono text-lg font-bold tracking-[0.3em] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                aria-label={showPin ? "Ẩn PIN" : "Hiện PIN"}
                title={showPin ? "Ẩn PIN" : "Hiện PIN"}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                {showPin ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </Field>

          <Field icon={<Lock className="h-4 w-4" />} label="Nhập lại PIN">
            <input
              required
              type={showPin ? "text" : "password"}
              inputMode="numeric"
              autoComplete="new-password"
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="••••••"
              minLength={6}
              maxLength={12}
              className="min-h-11 w-full bg-transparent font-mono text-lg font-bold tracking-[0.3em] outline-none"
            />
          </Field>

          <details
            open={showBeta}
            onToggle={(e) => setShowBeta((e.target as HTMLDetailsElement).open)}
            className="rounded-2xl border border-zinc-200 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-800/40"
          >
            <summary className="flex min-h-11 cursor-pointer select-none items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-zinc-600 dark:text-zinc-300">
              <span className="flex items-center gap-1.5">
                <Ticket className="h-4 w-4" />
                {initialBetaCode ? "Mã beta đã điền từ link" : "Tôi có mã beta"}
              </span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="px-3.5 pb-3">
              <input
                value={betaCode}
                onChange={(e) => setBetaCode(e.target.value.toUpperCase())}
                placeholder="Để trống nếu không có"
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 font-mono text-base font-semibold uppercase tracking-wider text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 sm:text-sm"
              />
              <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Mã beta chỉ cần khi đăng ký nhà mới; hỏi người đã giới thiệu bạn nếu chưa có. Mở
                link mời thì mã đã được điền sẵn.
              </p>
            </div>
          </details>

          {initialBetaCode && !showBeta && (
            <p className="px-1 text-sm leading-relaxed text-emerald-700 dark:text-emerald-400">
              Mã mời đã được điền sẵn. Bạn chỉ cần đặt tên nhà, tên đăng nhập và PIN.
            </p>
          )}

          <p className="px-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Tạo nhà nghĩa là bạn đồng ý{" "}
            <Link
              href="/dieu-khoan"
              target="_blank"
              className="-my-3 inline-block py-3 font-semibold text-blue-600 underline underline-offset-2 hover:no-underline dark:text-blue-400"
            >
              Điều khoản
            </Link>{" "}
            và{" "}
            <Link
              href="/bao-mat"
              target="_blank"
              className="-my-3 inline-block py-3 font-semibold text-blue-600 underline underline-offset-2 hover:no-underline dark:text-blue-400"
            >
              Bảo mật
            </Link>
            . Mã nhà (dự phòng khi không mở được link mời) nằm trong Cài đặt nhà.
          </p>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-3 py-2.5 text-center text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-base font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 sm:text-sm"
          >
            {loading ? "Đang tạo..." : "Tạo nhà và bắt đầu"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>
  );
};

const Field: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode }> = ({
  icon,
  label,
  children,
}) => (
  <label className="block rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
    <span className="mb-0.5 flex items-center gap-1.5 text-sm font-semibold text-zinc-600 dark:text-zinc-300">
      {icon}
      {label}
    </span>
    {children}
  </label>
);
