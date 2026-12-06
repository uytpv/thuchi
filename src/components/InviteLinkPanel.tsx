"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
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

/**
 * Tạo và hiển thị link mời + mã QR cho một thành viên.
 * Link chỉ dùng một lần; tạo link mới sẽ vô hiệu hoá link cũ.
 */
export const InviteLinkPanel: React.FC<InviteLinkPanelProps> = ({
  memberId,
  memberName,
  memberUsername,
  memberAvatar,
}) => {
  const [invite, setInvite] = useState<InviteData | null>(null);
  const [qr, setQr] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  const createInvite = useCallback(async () => {
    setLoading(true);
    setError("");
    setCopied(false);
    try {
      const res = await fetch("/api/family/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: memberId }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Không tạo được link mời");
        return;
      }
      setInvite(data.data);
      const dataUrl = await QRCode.toDataURL(data.data.url, {
        width: 280,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#18181b", light: "#ffffff" },
      });
      setQr(dataUrl);
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void createInvite();
  }, [createInvite]);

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
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="font-mono font-semibold text-zinc-600 dark:text-zinc-300">
              @{memberUsername || invite?.member.username || "…"}
            </span>{" "}
            · Chỉ dùng một lần · hết hạn {expiry || "sau 7 ngày"}
          </p>
        </div>
      </div>

      {loading && (
        <div className="mt-4 flex items-center justify-center gap-2 py-8 text-xs font-semibold text-blue-700 dark:text-blue-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tạo link mời…
        </div>
      )}

      {!loading && error && (
        <div className="mt-4 space-y-3">
          <p className="flex items-start gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
          <button
            type="button"
            onClick={() => void createInvite()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && invite && (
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
              <div className="h-44 w-44 animate-pulse rounded-2xl bg-white/70" />
            )}
          </div>

          <code className="block break-all rounded-xl border border-blue-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-zinc-700 dark:border-blue-900/60 dark:bg-zinc-900 dark:text-zinc-300">
            {invite.url}
          </code>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Đã sao chép" : "Sao chép link"}
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50 dark:bg-zinc-900 dark:text-blue-300 dark:ring-blue-900/60 dark:hover:bg-zinc-800"
            >
              <Share2 className="h-3.5 w-3.5" />
              Chia sẻ
            </button>
            <button
              type="button"
              onClick={() => void createInvite()}
              title="Tạo link mới (link cũ hết hiệu lực)"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Link mới
            </button>
          </div>

          <ol className="space-y-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
            <li>1. Gửi link qua Zalo / Messenger cho đúng người.</li>
            <li>2. Người nhận mở link, đặt PIN 4–8 số.</li>
            <li>3. Xong — máy đó vào thẳng, không cần nhớ mã nhà.</li>
          </ol>

          <p className="flex items-start gap-1.5 text-[10px] text-amber-700 dark:text-amber-400">
            <Clock className="mt-0.5 h-3 w-3 shrink-0" />
            Mỗi lần mở “Link mời” là tạo link mới — link đã gửi trước đó sẽ hết hiệu lực. Ai có
            link có thể đặt PIN mới, nên chỉ gửi cho đúng người.
          </p>
        </div>
      )}
    </div>
  );
};
