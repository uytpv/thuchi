"use client";

import React, { useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  Share2,
} from "lucide-react";

interface InviteLinkPanelProps {
  memberId: string;
  memberName: string;
  memberUsername?: string | null;
  memberAvatar?: string | null;
}

type InviteData = {
  url: string;
  expiresAt: string;
  days: number;
  member: { id: string; name: string; username: string; avatar?: string | null };
};

type Stage = "pin" | "creating" | "ready" | "error";

/**
 * Tạo và hiển thị link mời + mã QR cho một thành viên.
 * Chủ nhà phải nhập lại PIN trước khi tạo link; link dùng một lần.
 */
export const InviteLinkPanel: React.FC<InviteLinkPanelProps> = ({
  memberId,
  memberName,
  memberUsername,
  memberAvatar,
}) => {
  const [stage, setStage] = useState<Stage>("pin");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [invite, setInvite] = useState<InviteData | null>(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const createInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (stage === "creating") return;
    if (!/^\d{4,12}$/.test(pin)) {
      setPinError("Nhập PIN hiện tại của bạn");
      return;
    }

    setStage("creating");
    setPinError("");
    setError("");
    setCopied(false);
    try {
      const res = await fetch("/api/family/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: memberId, pin }),
      });
      const data = await res.json();
      if (!data.success) {
        const message = data.error || "Không tạo được link mời";
        if (res.status === 403 || /PIN/i.test(message)) {
          setPinError(message);
          setPin("");
          setStage("pin");
        } else {
          setError(message);
          setStage("error");
        }
        return;
      }
      setInvite(data.data);
      setStage("ready");
      try {
        const dataUrl = await QRCode.toDataURL(data.data.url, {
          width: 280,
          margin: 1,
          errorCorrectionLevel: "M",
          color: { dark: "#18181b", light: "#ffffff" },
        });
        setQr(dataUrl);
      } catch {
        setQr(""); // vẫn dùng được link chữ nếu QR lỗi
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
      setStage("error");
    }
  };

  const handleCopy = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Trình duyệt chặn sao chép — hãy giữ và chọn toàn bộ link bên dưới.");
    }
  };

  const handleShare = async () => {
    if (!invite) return;
    const text = `Mời ${memberName} vào sổ thu chi THU CHI.\nMở link, đặt PIN là vào ngay: ${invite.url}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "THU CHI — Lời mời vào nhà", text, url: invite.url });
        return;
      } catch {
        // Người dùng huỷ chia sẻ — không phải lỗi.
        return;
      }
    }
    await handleCopy();
  };

  const expiry = invite
    ? new Date(invite.expiresAt).toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "";

  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
      <div className="flex items-center gap-2">
        <span className="text-xl">{memberAvatar || "🙂"}</span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
            Link mời cho {memberName}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-mono font-semibold text-zinc-600 dark:text-zinc-300">
              @{memberUsername || invite?.member.username || "…"}
            </span>{" "}
            · Chỉ dùng một lần · hết hạn {expiry || "sau 7 ngày"}
          </p>
        </div>
      </div>

      {(stage === "pin" || stage === "creating") && (
        <form onSubmit={createInvite} className="mt-4 space-y-3">
          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
            Nhập PIN hiện tại của bạn để xác nhận. Mỗi lần tạo link mới, link cũ hết hiệu lực.
          </p>
          <label className="block rounded-2xl border border-blue-200 bg-white px-3.5 py-2 dark:border-blue-900/60 dark:bg-zinc-900">
            <span className="mb-0.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              PIN hiện tại
            </span>
            <input
              required
              autoFocus
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 12))}
              placeholder="••••"
              className="min-h-11 w-full rounded-lg bg-transparent font-mono text-lg font-bold tracking-[0.4em] text-zinc-900 outline-none dark:text-zinc-50"
            />
          </label>
          {pinError && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-400">
              {pinError}
            </p>
          )}
          <button
            type="submit"
            disabled={stage === "creating" || pin.length < 4}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-50 sm:min-h-11 sm:text-sm"
          >
            {stage === "creating" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang tạo link mời…
              </>
            ) : (
              "Tạo link mời"
            )}
          </button>
        </form>
      )}

      {stage === "error" && (
        <div className="mt-4 space-y-3">
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-400"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
          <button
            type="button"
            onClick={() => {
              setStage("pin");
              setPin("");
              setPinError("");
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
          >
            <RefreshCw className="h-4 w-4" />
            Thử lại
          </button>
        </div>
      )}

      {stage === "ready" && invite && (
        <div className="mt-4 space-y-3">
          <div className="flex justify-center">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- QR là data URL sinh tại chỗ, không cần tối ưu ảnh
              <img
                src={qr}
                alt={`Mã QR mời ${memberName} vào THU CHI`}
                className="h-44 w-44 rounded-2xl border border-blue-100 bg-white p-2 shadow-sm"
              />
            ) : (
              <div className="rounded-2xl border border-blue-100 bg-white px-4 py-3 text-xs text-zinc-500">
                Không vẽ được mã QR — hãy sao chép link bên dưới.
              </div>
            )}
          </div>

          <code className="block break-all rounded-xl border border-blue-200 bg-white px-3 py-2.5 font-mono text-xs leading-relaxed text-zinc-700 dark:border-blue-900/60 dark:bg-zinc-900 dark:text-zinc-300">
            {invite.url}
          </code>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700 sm:min-h-11"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Đã sao chép" : "Sao chép link"}
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-bold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50 dark:bg-zinc-900 dark:text-blue-300 dark:ring-blue-900/60 dark:hover:bg-zinc-800 sm:min-h-11"
            >
              <Share2 className="h-4 w-4" />
              Chia sẻ
            </button>
            <button
              type="button"
              onClick={() => {
                setStage("pin");
                setPin("");
                setInvite(null);
                setQr("");
              }}
              title="Tạo link mới (link cũ hết hiệu lực)"
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-bold text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700 dark:hover:bg-zinc-800 sm:min-h-11"
            >
              <RefreshCw className="h-4 w-4" />
              Link mới
            </button>
          </div>

          <ol className="space-y-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            <li>1. Gửi link qua Zalo / Messenger cho đúng người.</li>
            <li>2. Người nhận mở link, đặt PIN 6–12 số.</li>
            <li>3. Xong — máy đó vào thẳng, không cần nhớ mã nhà.</li>
          </ol>

          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-amber-700 dark:text-amber-400">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Ai có link có thể đặt PIN mới, nên chỉ gửi cho đúng người. Tạo link mới sẽ vô hiệu hoá
            link đã gửi trước đó.
          </p>
        </div>
      )}
    </div>
  );
};
