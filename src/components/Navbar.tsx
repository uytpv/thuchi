import React from "react";
import {
  Wallet,
  TrendingUp,
  Calendar,
  CreditCard,
  PlusCircle,
  UserPlus,
  Upload,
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
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200 dark:bg-zinc-900/95 dark:border-zinc-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Tên ứng dụng */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 text-xl">
              💶
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg leading-tight text-zinc-900 dark:text-zinc-50">
                THU CHI
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block">
                Quản lý dòng tiền thông minh
              </p>
            </div>
          </div>

          {/* Người dùng đăng nhập hiện tại & Nút nhập nhanh */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Hiển thị tài khoản đang đăng nhập */}
            {currentUser && (
              <button
                onClick={onSwitchUser}
                title="Đăng xuất khỏi thiết bị này (lần sau cần link mời hoặc mã nhà + PIN)"
                className="flex items-center gap-2 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-xl text-xs sm:text-sm font-semibold transition-all border border-zinc-200 dark:border-zinc-700"
              >
                <span className="text-base">{currentUser.avatar || "👤"}</span>
                <span className="text-zinc-900 dark:text-zinc-100 font-bold max-w-[100px] truncate">
                  {currentUser.name}
                </span>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-normal">
                  Thoát
                </span>
              </button>
            )}

            {/* Nút thêm thành viên — chỉ chủ nhà */}
            {currentUser?.role === "OWNER" && (
              <button
                onClick={onOpenAddMember}
                title="Thêm thành viên mới vào gia đình"
                aria-label="Thêm thành viên"
                className="flex min-h-11 min-w-11 items-center justify-center p-2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 rounded-xl transition-all"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            )}

            {onOpenImport && (
              <button
                onClick={onOpenImport}
                title="Nhập sao kê CSV"
                className="p-2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 rounded-xl transition-all"
              >
                <Upload className="w-4 h-4" />
              </button>
            )}

            {/* Nút thêm giao dịch */}
            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-blue-500/20 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">Nhập thu chi</span>
              <span className="sm:hidden">Nhập</span>
            </button>
          </div>
        </div>

        {/* Thanh tab lọc theo từng thành viên & các trang */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1 border-t border-zinc-100 dark:border-zinc-800/80">
          {/* Tab navigation chuyển trang */}
          <nav className="flex space-x-1 sm:space-x-4 overflow-x-auto no-scrollbar">
            {[
              { id: "dashboard", label: "Dashboard Dự báo", icon: TrendingUp },
              { id: "transactions", label: "Sổ giao dịch", icon: Wallet },
              { id: "recurring", label: "Khoản định kỳ", icon: Calendar },
              { id: "accounts", label: "Tài khoản & Tỷ giá", icon: CreditCard },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`flex items-center gap-1.5 py-2 px-2.5 border-b-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400 font-semibold"
                      : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Lọc đối tượng linh hoạt (Uy, Huệ, Quán, Con cái...) */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
            <span className="text-[11px] text-zinc-400 shrink-0 mr-1 hidden sm:inline">
              Xem ví:
            </span>
            <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-xl text-xs font-medium">
              <button
                onClick={() => setSelectedOwner("ALL")}
                className={`px-2 py-1 rounded-lg transition-all ${
                  selectedOwner === "ALL"
                    ? "bg-white dark:bg-zinc-700 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
                    : "text-zinc-600 dark:text-zinc-400"
                }`}
              >
                Gộp chung
              </button>

              {members.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedOwner(m.username)}
                  className={`px-2 py-1 rounded-lg transition-all flex items-center gap-1 ${
                    selectedOwner.toLowerCase() === m.username.toLowerCase()
                      ? "bg-white dark:bg-zinc-700 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-zinc-800 dark:bg-zinc-900/95"
      >
        <div className="grid grid-cols-4">
          {[
            { id: "dashboard", label: "Dự báo", icon: TrendingUp },
            { id: "transactions", label: "Giao dịch", icon: Wallet },
            { id: "recurring", label: "Định kỳ", icon: Calendar },
            { id: "accounts", label: "Tài khoản", icon: CreditCard },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-semibold transition-colors ${
                  isActive
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-zinc-500 dark:text-zinc-400"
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
