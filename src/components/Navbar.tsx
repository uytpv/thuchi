import React from "react";
import {
  Wallet,
  TrendingUp,
  Calendar,
  CreditCard,
  PlusCircle,
  UserPlus,
  Upload,
  ChevronDown,
} from "lucide-react";
import { FamilyMember } from "./LoginModal";

interface NavbarProps {
  activeTab: "dashboard" | "transactions" | "recurring" | "accounts";
  setActiveTab: (tab: "dashboard" | "transactions" | "recurring" | "accounts") => void;
  selectedOwner: string;
  setSelectedOwner: (owner: string) => void;
  currentUser: FamilyMember | null;
  members: FamilyMember[];
  onOpenAddModal: () => void;
  onSwitchUser: () => void;
  onOpenAddMember: () => void;
  onOpenImport?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  selectedOwner,
  setSelectedOwner,
  currentUser,
  members,
  onOpenAddModal,
  onSwitchUser,
  onOpenAddMember,
  onOpenImport,
}) => {
  const ownerSelectValue =
    selectedOwner === "ALL"
      ? "ALL"
      : members.find((m) => m.username.toLowerCase() === selectedOwner.toLowerCase())?.username ??
        "ALL";

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-2">
          {/* Logo & Tên ứng dụng */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-lg text-white shadow-md shadow-blue-500/20 sm:h-10 sm:w-10 sm:text-xl">
              💶
            </div>
            <div className="min-w-0">
              <h1 className="whitespace-nowrap text-base font-bold leading-tight text-zinc-900 dark:text-zinc-50 sm:text-lg">
                THU CHI
              </h1>
              <p className="hidden text-xs text-zinc-500 dark:text-zinc-400 sm:block">
                Quản lý dòng tiền thông minh
              </p>
            </div>
          </div>

          {/* Người dùng đăng nhập hiện tại & Nút nhập nhanh */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Hiển thị tài khoản đang đăng nhập */}
            {currentUser && (
              <button
                type="button"
                onClick={onSwitchUser}
                title="Đăng xuất khỏi thiết bị này (lần sau cần link mời hoặc mã nhà + PIN)"
                className="flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-100 px-2 text-sm font-semibold transition-all hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 sm:gap-2 sm:px-3"
              >
                <span className="text-base">{currentUser.avatar || "👤"}</span>
                <span className="max-w-[72px] truncate font-bold text-zinc-900 dark:text-zinc-100 sm:max-w-[120px]">
                  {currentUser.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400 sm:hidden" />
                <span className="hidden text-xs font-normal text-blue-600 dark:text-blue-400 sm:inline">
                  Thoát
                </span>
              </button>
            )}

            {/* Nút thêm thành viên — chỉ chủ nhà, ẩn trên điện thoại (nằm trong Cài đặt nhà) */}
            {currentUser?.role === "OWNER" && (
              <button
                type="button"
                onClick={onOpenAddMember}
                title="Thêm thành viên mới vào gia đình"
                aria-label="Thêm thành viên"
                className="hidden min-h-11 min-w-11 items-center justify-center rounded-xl bg-zinc-100 p-2 text-zinc-500 transition-all hover:text-zinc-800 dark:bg-zinc-800 dark:hover:text-zinc-200 sm:flex"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}

            {/* Nhập sao kê CSV: trên điện thoại nằm trong tab Giao dịch */}
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                title="Nhập sao kê CSV"
                aria-label="Nhập sao kê CSV"
                className="hidden min-h-11 min-w-11 items-center justify-center rounded-xl bg-zinc-100 p-2 text-zinc-500 transition-all hover:text-zinc-800 dark:bg-zinc-800 dark:hover:text-zinc-200 sm:flex"
              >
                <Upload className="h-4 w-4" />
              </button>
            )}

            {/* Nút thêm giao dịch */}
            <button
              type="button"
              onClick={onOpenAddModal}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-95 sm:px-4"
            >
              <PlusCircle className="h-4 w-4" />
              <span className="hidden sm:inline">Nhập thu chi</span>
              <span className="sm:hidden">Nhập</span>
            </button>
          </div>
        </div>

        {/* Tab navigation chuyển trang — chỉ hiện từ tablet trở lên; điện thoại dùng thanh dưới */}
        <nav className="hidden space-x-1 overflow-x-auto border-t border-zinc-100 no-scrollbar dark:border-zinc-800/80 sm:flex sm:space-x-4">
          {[
            { id: "dashboard", label: "Tổng quan", icon: TrendingUp },
            { id: "transactions", label: "Sổ giao dịch", icon: Wallet },
            { id: "recurring", label: "Khoản định kỳ", icon: Calendar },
            { id: "accounts", label: "Ví & Cài đặt", icon: CreditCard },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "border-blue-600 font-semibold text-blue-600 dark:border-blue-400 dark:text-blue-400"
                    : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Lọc đối tượng linh hoạt (Uy, Huệ, Quán, Con cái...) */}
        <div className="pb-2 pt-1">
          {/* Điện thoại: chọn ví gọn trong một ô, không bị cắt ngang */}
          <div className="flex items-center gap-2 sm:hidden">
            <label
              htmlFor="owner-filter-mobile"
              className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400"
            >
              Xem ví:
            </label>
            <select
              id="owner-filter-mobile"
              value={ownerSelectValue}
              onChange={(e) => setSelectedOwner(e.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <option value="ALL">🏠 Gộp chung (cả nhà)</option>
              {members.map((m) => (
                <option key={m.id} value={m.username}>
                  {m.avatar} {m.name.replace("Anh ", "").replace("Chị ", "")}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden items-center gap-1 overflow-x-auto no-scrollbar sm:flex">
            <span className="mr-1 shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
              Xem ví:
            </span>
            <div className="flex items-center rounded-xl bg-zinc-100 p-0.5 text-xs font-medium dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => setSelectedOwner("ALL")}
                className={`min-h-9 rounded-lg px-3 py-1.5 transition-all ${
                  selectedOwner === "ALL"
                    ? "bg-white font-bold text-blue-600 shadow-sm dark:bg-zinc-700 dark:text-blue-400"
                    : "text-zinc-600 dark:text-zinc-400"
                }`}
              >
                Gộp chung
              </button>

              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedOwner(m.username)}
                  className={`flex min-h-9 items-center gap-1 rounded-lg px-3 py-1.5 transition-all ${
                    selectedOwner.toLowerCase() === m.username.toLowerCase()
                      ? "bg-white font-bold text-blue-600 shadow-sm dark:bg-zinc-700 dark:text-blue-400"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  <span>{m.avatar}</span>
                  <span>{m.name.replace("Anh ", "").replace("Chị ", "")}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Thanh điều hướng dưới màn hình điện thoại — vùng chạm 56px */}
      <nav
        aria-label="Điều hướng chính"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95 sm:hidden"
      >
        <div className="grid grid-cols-4">
          {[
            { id: "dashboard", label: "Dự báo", icon: TrendingUp },
            { id: "transactions", label: "Giao dịch", icon: Wallet },
            { id: "recurring", label: "Định kỳ", icon: Calendar },
            { id: "accounts", label: "Ví", icon: CreditCard },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-semibold transition-colors ${
                  isActive ? "text-blue-600 dark:text-blue-400" : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
