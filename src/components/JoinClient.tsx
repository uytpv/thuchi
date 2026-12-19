"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Loader2, Lock, ShieldCheck, Smartphone } from "lucide-react";

interface JoinInfo {
  familyName: string;
  memberName: string;
  memberAvatar?: string | null;
  expiresAt: string;
}

type Stage = "loading" | "error" | "ready" | "joining" | "done";

export const JoinClient: React.FC<{ token: string }> = ({ token }) => {
  const [stage, setStage] = useState<Stage>("loading");
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [error, setError] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/join/${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!alive) return;
        if (data.success) {
          setInfo(data.data);
          setStage("ready");
        } else {
          setError(data.error || "Link mời không còn hiệu lực");
          setStage("error");
        }
      } catch {
        if (!alive) return;
        setError("Không kết nối được máy chủ");
        setStage("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!/^\d{6,12}$/.test(pin)) {
      setError("PIN phải là 6–12 chữ số");
      return;
    }
    if (pin !== confirmPin) {
      setError("Hai lần nhập PIN chưa giống nhau");
      return;
    }

    setStage("joining");
    try {
      const res = await fetch(`/api/join/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (data.success) {
        setStage("done");
        setTimeout(() => window.location.replace("/"), 900);
      } else {
        setError(data.error || "Không vào được nhà");
        setStage("ready");
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
      setStage("ready");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-zinc-100 to-blue-50 p-4 dark:from-zinc-950 dark:to-indigo-950">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">
        <div className="space-y-1 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-2xl text-white shadow-lg shadow-blue-500/20">
            💶
          </div>
          <h1 className="pt-2 text-xl font-bold text-zinc-900 dark:text-zinc-50">THU CHI</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Quản lý dòng tiền thông minh</p>
        </div>

        {stage === "loading" && (
          <div className="flex flex-col items-center gap-3 py-12 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            Đang mở lời mời…
          </div>
        )}

        {stage === "error" && (
          <div className="mt-6 space-y-4">
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300"
            >
              {error}
            </div>
            <Link
              href="/"
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-base font-bold text-white hover:bg-blue-700 sm:text-sm"
            >
              Về trang đăng nhập
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {(stage === "ready" || stage === "joining") && info && (
          <>
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Bạn được mời vào nhà
              </p>
              <p className="mt-0.5 break-words text-base font-bold text-zinc-900 dark:text-zinc-50">
                {info.familyName}
              </p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                {info.memberAvatar || "🙂"} {info.memberName}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3">
              <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
                Đặt PIN mới để vào sổ. Bạn chỉ cần làm bước này một lần.
              </p>

              <label className="block rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                <span className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <Lock className="h-3.5 w-3.5" />
                  PIN mới (6–12 chữ số)
                </span>
                <input
                  required
                  autoFocus
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
                  placeholder="••••"
                  className="min-h-11 w-full bg-transparent font-mono text-lg font-bold tracking-[0.4em] text-zinc-900 outline-none dark:text-zinc-50"
                />
              </label>

              <label className="block rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
                <span className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Nhập lại PIN
                </span>
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
                  placeholder="••••"
                  className="min-h-11 w-full bg-transparent font-mono text-lg font-bold tracking-[0.4em] text-zinc-900 outline-none dark:text-zinc-50"
                />
              </label>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-400"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={stage === "joining"}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3 text-base font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 sm:text-sm"
              >
                {stage === "joining" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang vào nhà…
                  </>
                ) : (
                  <>
                    Vào sổ thu chi
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-4 flex items-start justify-center gap-1.5 text-center text-xs text-zinc-500 dark:text-zinc-400">
              <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Thiết bị này được ghi nhớ 1 năm — lần sau mở là vào. Có thể thu hồi trong Cài đặt.
            </p>
          </>
        )}

        {stage === "done" && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-500" />
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
              Đã vào nhà {info?.familyName}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Đang mở sổ thu chi…</p>
          </div>
        )}
      </div>
    </div>
  );
};
