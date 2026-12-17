"use client";

import React, { useState } from "react";
import { Check, CheckCircle2, UserPlus, X } from "lucide-react";
import { InviteLinkPanel } from "./InviteLinkPanel";
import { normalizeUsername, slugifyUsername, USERNAME_MAX } from "@/lib/username";
import { useEscapeClose } from "@/lib/use-escape-close";

interface MemberManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type CreatedMember = {
  id: string;
  name: string;
  username: string;
  avatar?: string | null;
};

export const MemberManagementModal: React.FC<MemberManagementModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [role, setRole] = useState("ADULT");
  const [avatar, setAvatar] = useState("👦");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedMember | null>(null);

  const emojiList = ["👦", "👧", "👶", "🧑", "👨", "👩", "🏪", "💼", "⭐"];

  const resetAndClose = () => {
    if (loading) return;
    setName("");
    setUsername("");
    setUsernameTouched(false);
    setRole("ADULT");
    setAvatar("👦");
    setError("");
    setCreated(null);
    onClose();
  };

  // Đóng bằng Esc hoặc bấm ra ngoài.
  useEscapeClose(isOpen, resetAndClose, loading);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    // Tự sinh username không dấu, trừ khi người dùng đã tự sửa.
    if (!usernameTouched) setUsername(slugifyUsername(val));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !username) {
      setError("Vui lòng nhập tên và tên đăng nhập");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, username, role, avatar }),
      });

      const data = await res.json();
      if (data.success) {
        setCreated(data.data);
        onSuccess();
      } else {
        setError(data.error || "Có lỗi xảy ra");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      onClick={loading ? undefined : resetAndClose}
      role="dialog"
      aria-modal="true"
      aria-label="Thêm thành viên gia đình"
    >
      <div
        className="my-auto w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-100 p-4 dark:border-zinc-800 sm:p-5">
          <div className="flex items-center gap-2">
            {created ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <UserPlus className="h-5 w-5 text-blue-600" />
            )}
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 sm:text-lg">
              {created ? "Đã thêm thành viên" : "Thêm thành viên gia đình"}
            </h2>
          </div>
          <button
            onClick={resetAndClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {created ? (
          <div className="space-y-4 p-4 sm:p-6">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              <span className="font-bold text-zinc-900 dark:text-zinc-50">
                {created.avatar} {created.name}
              </span>{" "}
              đã có tài khoản với tên đăng nhập{" "}
              <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs font-bold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
                @{created.username}
              </code>
              . Gửi link dưới đây để họ tự đặt PIN và vào nhà — không cần nhớ mã nhà.
            </p>

            <InviteLinkPanel
              memberId={created.id}
              memberName={created.name}
              memberUsername={created.username}
              memberAvatar={created.avatar}
            />

            <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              Nếu không mở được link: họ mở link một lần để đặt PIN, sau đó có thể đăng nhập bằng
              mã nhà + tên đăng nhập{" "}
              <strong className="font-semibold text-zinc-700 dark:text-zinc-200">
                @{created.username}
              </strong>{" "}
              + PIN. Tên đăng nhập cũng hiện trong mục “Thành viên &amp; lời mời”.
            </p>

            <button
              type="button"
              onClick={resetAndClose}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-sm font-bold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
            >
              <Check className="h-4 w-4" />
              Xong
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-6">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Tạo tài khoản cho người thân, rồi gửi link mời qua Zalo/Messenger. Họ tự đặt PIN — bạn
              không phải nghĩ PIN hộ.
            </p>

            {/* Chọn Emoji đại diện */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Chọn biểu tượng đại diện
              </label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {emojiList.map((em) => (
                  <button
                    type="button"
                    key={em}
                    onClick={() => setAvatar(em)}
                    className={`rounded-xl p-2 text-2xl transition-all ${
                      avatar === em
                        ? "scale-110 border-2 border-blue-500 bg-blue-100 dark:bg-blue-900/60"
                        : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            {/* Họ tên */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Tên thành viên
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="VD: Bé An, Bé Minh, Con trai lớn..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            {/* Tên đăng nhập */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Tên đăng nhập
              </label>
              <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-50 focus-within:ring-2 focus-within:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800">
                <span className="pl-4 pr-1 font-mono text-sm font-bold text-zinc-400">@</span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => {
                    setUsernameTouched(true);
                    setUsername(normalizeUsername(e.target.value));
                  }}
                  placeholder="tuyet_minh"
                  maxLength={USERNAME_MAX}
                  className="w-full bg-transparent py-2.5 pr-4 font-mono text-sm font-semibold outline-none"
                />
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-zinc-400">
                Tự sinh từ tên, bỏ dấu tiếng Việt. Dùng để đăng nhập khi không mở link mời — chỉ
                chữ thường, số và dấu _, 2–20 ký tự.
              </p>
            </div>

            {/* Vai trò */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Vai trò
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium outline-none dark:border-zinc-700 dark:bg-zinc-800 sm:text-sm"
              >
                <option value="CHILD">Con cái</option>
                <option value="PARENT">Bố / Mẹ</option>
                <option value="ADULT">Người lớn</option>
                <option value="BUSINESS">Quán / Kinh doanh</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700"
              >
                {loading ? (
                  "Đang tạo..."
                ) : (
                  <>
                    <Check className="h-4 w-4" /> Tạo thành viên
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
