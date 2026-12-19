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
  KeyRound,
  Link2,
  Lock,
  PlusCircle,
  User,
  X,
} from "lucide-react";

export interface FamilyMember {
  id: string;
  username: string;
  name: string;
  role: string;
  avatar?: string | null;
  color?: string | null;
  family?: {
    id: string;
    name: string;
    inviteCode: string;
    currency: string;
    eurVndRate: number;
  };
}

interface LoginModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onLoginSuccess: (user: FamilyMember) => void;
  onCreateFamily: () => void;
  error?: string;
}

const LAST_USERNAME_KEY = "thuchi_last_username";

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  onCreateFamily,
}) => {
  const [inviteCode, setInviteCode] = useState("");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [showFamilyCode, setShowFamilyCode] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    // Chỉ nhớ tên đăng nhập; không điền sẵn mã nhà sau khi đăng xuất.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc giá trị đã lưu trên thiết bị
    setUsername(localStorage.getItem(LAST_USERNAME_KEY) ?? "");
    setInviteCode("");
    setPin("");
    setShowPin(false);
    setRememberDevice(false);
    setShowFamilyCode(false);
    setShowForgot(false);
    setError("");
  }, [isOpen]);

  useEscapeClose(isOpen, () => onClose?.(), loading);

  if (!isOpen) return null;

  const close = () => {
    if (loading) return;
    onClose?.();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteCode.trim().toUpperCase(),
          username: username.trim(),
          pin,
          rememberDevice,
        }),
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem(LAST_USERNAME_KEY, username.trim().toLowerCase());
        onLoginSuccess(data.data);
      } else {
        setError(data.error || "Đăng nhập không thành công");
        if (/mã nhà/i.test(data.error || "")) setShowFamilyCode(true);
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
      aria-label="Đăng nhập THU CHI"
    >
      <div
        className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-3xl sm:p-7"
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

        <div className="space-y-1 pr-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-2xl text-white shadow-lg shadow-blue-500/20">
            💶
          </div>
          <h2 className="pt-2 text-xl font-bold text-zinc-900 dark:text-zinc-50">Chào mừng trở lại</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Đăng nhập vào sổ thu chi của nhà</p>
        </div>

        {/* Cách vào dễ nhất: link mời */}
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <p className="flex items-start gap-2 text-sm leading-relaxed text-emerald-800 dark:text-emerald-300">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong className="font-bold">Được mời vào nhà?</strong> Mở link người nhà gửi qua
              Zalo/Messenger. Link tự đưa bạn vào — không cần mã nhà hay PIN cũ.
            </span>
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-4 space-y-3">
          <Field icon={<User className="h-4 w-4" />} label="Tên đăng nhập">
            <input
              required
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder="uy, hue…"
              maxLength={20}
              className="min-h-11 w-full bg-transparent text-base text-zinc-900 outline-none dark:text-zinc-50"
            />
          </Field>

          <Field icon={<Lock className="h-4 w-4" />} label="PIN">
            <div className="flex items-center gap-2">
              <input
                required
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                autoComplete="current-password"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
                placeholder="4–12 chữ số"
                maxLength={12}
                className="min-h-11 w-full bg-transparent font-mono text-lg font-bold tracking-[0.25em] text-zinc-900 outline-none dark:text-zinc-50"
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

          <div className="flex items-start justify-between gap-3 px-0.5">
            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-1 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-blue-600"
              />
              <span>
                <span className="block font-semibold">Ghi nhớ thiết bị này 1 năm</span>
                <span className="block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Lần sau mở app là vào thẳng. Không bật: phiên chỉ giữ 1 ngày.
                </span>
              </span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowForgot((v) => !v)}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Quên PIN?
          </button>
          {showForgot && (
            <p className="rounded-xl bg-zinc-50 p-3 text-sm leading-relaxed text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
              Nhờ <strong>chủ nhà</strong> tạo link đặt lại PIN trong{" "}
              <em>Cài đặt nhà → Thành viên &amp; lời mời</em>. Link dùng một lần, hết hạn sau 3
              ngày.{" "}
              <Link href="/gioi-thieu#faq-pin" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                Xem hướng dẫn
              </Link>
            </p>
          )}

          <details
            open={showFamilyCode}
            onToggle={(e) => setShowFamilyCode((e.target as HTMLDetailsElement).open)}
            className="rounded-2xl border border-zinc-200 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-800/40"
          >
            <summary className="flex min-h-11 cursor-pointer select-none items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-zinc-600 dark:text-zinc-300">
              <span className="flex items-center gap-1.5">
                <Home className="h-4 w-4" />
                Tôi có mã nhà
              </span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="px-3.5 pb-3">
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="VD: Y6H9Y9V8"
                maxLength={12}
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 font-mono text-base font-bold uppercase tracking-widest text-zinc-900 outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 sm:text-sm"
              />
              <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Chỉ cần khi tên đăng nhập + PIN trùng ở nhiều nhà. Không nhớ mã thì cứ để trống.
              </p>
            </div>
          </details>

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
            {loading ? "Đang xác thực..." : "Đăng nhập"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="mt-4 border-t border-zinc-100 pt-4 text-center dark:border-zinc-800">
          <button
            type="button"
            onClick={onCreateFamily}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <PlusCircle className="h-4 w-4" />
            Tạo nhà miễn phí
          </button>
        </div>

        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <KeyRound className="h-3.5 w-3.5" />
          PIN được mã hóa, dữ liệu chỉ thuộc về gia đình bạn.
        </p>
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
