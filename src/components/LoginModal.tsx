"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Home,
  KeyRound,
  Link2,
  Lock,
  Smartphone,
  User,
  PlusCircle,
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
  onLoginSuccess: (user: FamilyMember) => void;
  onCreateFamily: () => void;
  error?: string;
}

const INVITE_KEY = "thuchi_invite_code";

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onLoginSuccess, onCreateFamily }) => {
  const [inviteCode, setInviteCode] = useState("");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc giá trị đã lưu trên thiết bị
      setInviteCode(localStorage.getItem(INVITE_KEY) ?? "");
      setUsername(localStorage.getItem("thuchi_last_username") ?? "");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: inviteCode.trim().toUpperCase(), username: username.trim(), pin }),
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem(INVITE_KEY, inviteCode.trim().toUpperCase());
        localStorage.setItem("thuchi_last_username", username.trim().toLowerCase());
        onLoginSuccess(data.data);
      } else {
        setError(data.error || "Đăng nhập không thành công");
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/80 p-4 backdrop-blur-md">
      <div className="my-auto w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
        <div className="space-y-1 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-2xl text-white shadow-lg shadow-blue-500/20">
            💶
          </div>
          <h2 className="pt-2 text-xl font-bold text-zinc-900 dark:text-zinc-50">Chào mừng đến THU CHI</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Quản lý dòng tiền thông minh</p>
        </div>

        {/* Cách vào dễ nhất: link mời */}
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong className="font-bold">Được mời vào nhà?</strong> Mở link người nhà gửi qua
              Zalo/Messenger. Link tự đặt PIN và đưa bạn vào luôn — không cần mã nhà.
            </span>
          </p>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            Hoặc đăng nhập bằng tên + PIN
          </span>
          <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <form onSubmit={handleLogin} className="mt-4 space-y-3">
          <Field icon={<Home className="h-4 w-4" />} label="Mã nhà (không bắt buộc)">
            <input
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="VD: Y6H9Y9V8 — không nhớ thì để trống"
              maxLength={12}
              className="w-full bg-transparent font-mono text-sm font-bold uppercase tracking-widest text-zinc-900 outline-none dark:text-zinc-50"
            />
          </Field>
          <p className="-mt-1.5 px-1 text-[10px] leading-relaxed text-zinc-400">
            Không nhớ mã nhà? Cứ để trống — app tự tìm nhà theo tên đăng nhập và PIN của bạn.
          </p>

          <Field icon={<User className="h-4 w-4" />} label="Tên đăng nhập">
            <input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="uy, hue..."
              className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-zinc-50"
            />
          </Field>

          <Field icon={<Lock className="h-4 w-4" />} label="PIN">
            <input
              required
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              maxLength={12}
              className="w-full bg-transparent text-lg font-mono font-bold tracking-[0.4em] text-zinc-900 outline-none dark:text-zinc-50"
            />
          </Field>

          {error && <p className="text-center text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? "Đang xác thực..." : "Vào sổ thu chi"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[10px] text-zinc-400">
          <Smartphone className="h-3 w-3 shrink-0" />
          Thiết bị này được ghi nhớ 1 năm — lần sau mở app là vào thẳng.
        </p>

        <div className="mt-4 border-t border-zinc-100 pt-4 text-center dark:border-zinc-800">
          <button
            onClick={onCreateFamily}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Tạo nhà mới (miễn phí)
          </button>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1 text-[10px] text-zinc-400">
          <KeyRound className="h-3 w-3" />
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
    <span className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
      {icon}
      {label}
    </span>
    {children}
  </label>
);
