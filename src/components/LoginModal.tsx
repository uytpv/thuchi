"use client";

import React, { useState } from "react";
import { User, Lock, ArrowRight, ShieldCheck, Plus } from "lucide-react";

export interface FamilyMember {
  id: string;
  username: string;
  name: string;
  role: string;
  avatar?: string;
  color?: string;
}

interface LoginModalProps {
  isOpen: boolean;
  members: FamilyMember[];
  onLoginSuccess: (user: FamilyMember) => void;
  onOpenAddMember: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  members,
  onLoginSuccess,
  onOpenAddMember,
}) => {
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSelectMember = (member: FamilyMember) => {
    setSelectedMember(member);
    setPin("");
    setError("");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: selectedMember.username,
          pin,
        }),
      });

      const data = await res.json();
      if (data.success) {
        onLoginSuccess(data.data);
      } else {
        setError(data.error || "Mã PIN không chính xác");
      }
    } catch (err) {
      console.error(err);
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl w-full max-w-md shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white mx-auto shadow-lg shadow-blue-500/20 text-2xl">
            👨‍👩‍👧‍👦
          </div>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 pt-2">
            Ai đang sử dụng?
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Chọn tài khoản của bạn để ghi nhận thu chi chính xác
          </p>
        </div>

        {!selectedMember ? (
          /* DANH SÁCH THÀNH VIÊN ĐỂ CHỌN */
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {members.map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleSelectMember(m)}
                  className="flex flex-col items-center p-4 rounded-2xl border-2 border-zinc-100 dark:border-zinc-800 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-zinc-800/80 transition-all text-center group active:scale-95"
                >
                  <span className="text-3xl sm:text-4xl mb-2 group-hover:scale-110 transition-transform">
                    {m.avatar || "👤"}
                  </span>
                  <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    {m.name}
                  </span>
                  <span className="text-[10px] text-zinc-400 mt-0.5">
                    {m.role === "PARENT"
                      ? "Bố Mẹ"
                      : m.role === "CHILD"
                      ? "Con cái"
                      : m.role === "BUSINESS"
                      ? "Kinh doanh"
                      : "Thành viên"}
                  </span>
                </button>
              ))}
            </div>

            {/* Nút thêm thành viên mới */}
            <button
              onClick={onOpenAddMember}
              className="w-full py-3 border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-blue-500 rounded-2xl text-xs font-semibold text-zinc-500 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Thêm con cái / thành viên mới
            </button>
          </div>
        ) : (
          /* FORM NHẬP MÃ PIN */
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="flex items-center justify-between bg-zinc-50 dark:bg-zinc-800/60 p-3 rounded-2xl border border-zinc-200 dark:border-zinc-700">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{selectedMember.avatar || "👤"}</span>
                <div>
                  <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-50">
                    {selectedMember.name}
                  </h3>
                  <span className="text-[11px] text-zinc-400">
                    Đăng nhập tài khoản
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                Đổi người
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                Nhập mã PIN (Mặc định: 1234)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  maxLength={6}
                  autoFocus
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Mã PIN 4 số"
                  className="w-full pl-10 pr-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl text-center text-xl tracking-widest font-mono font-bold text-zinc-900 dark:text-zinc-50 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-600 dark:text-red-400 font-medium text-center">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-2xl font-bold text-sm shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <span>Đang xác thực...</span>
              ) : (
                <>
                  <span>Vào sổ thu chi</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
