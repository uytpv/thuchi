"use client";

import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Home, Lock, User, Ticket } from "lucide-react";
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
  const [betaCode, setBetaCode] = useState(initialBetaCode);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/families", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ familyName, name, username, pin, betaCode }),
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem("thuchi_invite_code", data.data.family.inviteCode);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
        <button
          onClick={onClose}
          className="mb-4 inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại đăng nhập
        </button>

        <div className="space-y-1">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">Tạo nhà mới</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
              className="w-full bg-transparent text-sm outline-none"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field icon={<User className="h-4 w-4" />} label="Tên của bạn">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Anh Uy"
                className="w-full bg-transparent text-sm outline-none"
              />
            </Field>
            <Field icon={<User className="h-4 w-4" />} label="Tên đăng nhập">
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                placeholder="uy"
                className="w-full bg-transparent text-sm outline-none"
              />
            </Field>
          </div>

          <Field icon={<Lock className="h-4 w-4" />} label="PIN (6-12 chữ số)">
            <input
              required
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="••••••"
              minLength={6}
              maxLength={12}
              className="w-full bg-transparent text-lg font-mono font-bold tracking-[0.3em] outline-none"
            />
          </Field>

          <Field
            icon={<Ticket className="h-4 w-4" />}
            label={initialBetaCode ? "Mã beta (đã điền từ link)" : "Mã beta (nếu có)"}
          >
            <input
              value={betaCode}
              onChange={(e) => setBetaCode(e.target.value.toUpperCase())}
              placeholder="Để trống nếu không cần"
              className="w-full bg-transparent text-sm outline-none"
            />
          </Field>

          {initialBetaCode && (
            <p className="text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-400">
              Mã mời đã được điền sẵn. Bạn chỉ cần đặt tên nhà, tên đăng nhập và PIN.
            </p>
          )}

          {error && <p className="text-center text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-sm font-bold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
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
    <span className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
      {icon}
      {label}
    </span>
    {children}
  </label>
);
