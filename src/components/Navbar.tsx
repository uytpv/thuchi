import React from "react";
import {
  Wallet,
  TrendingUp,
  Calendar,
  CreditCard,
  PlusCircle,
  Users,
} from "lucide-react";

interface NavbarProps {
  activeTab: "dashboard" | "transactions" | "recurring" | "accounts";
  setActiveTab: (tab: "dashboard" | "transactions" | "recurring" | "accounts") => void;
  selectedOwner: string;
  setSelectedOwner: (owner: string) => void;
  onOpenAddModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  selectedOwner,
  setSelectedOwner,
  onOpenAddModal,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-zinc-200 dark:bg-zinc-900/95 dark:border-zinc-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Tên ứng dụng */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg leading-tight text-zinc-900 dark:text-zinc-50">
                Thu Chi Gia Đình & Quán
              </h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block">
                Quản lý dòng tiền thông minh • EUR & VND
              </p>
            </div>
          </div>

          {/* Bộ lọc người dùng & Nút thêm nhanh */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Lọc đối tượng nhanh */}
            <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl text-xs sm:text-sm font-medium">
              {[
                { id: "ALL", label: "Gộp chung", icon: Users },
                { id: "UY", label: "Uy" },
                { id: "HUE", label: "Huệ" },
                { id: "QUAN", label: "Quán" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelectedOwner(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg transition-all ${
                    selectedOwner === item.id
                      ? "bg-white dark:bg-zinc-700 text-blue-600 dark:text-blue-400 shadow-sm font-semibold"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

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

        {/* Tab navigation chuyển trang */}
        <nav className="flex space-x-1 sm:space-x-6 overflow-x-auto no-scrollbar py-1">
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
                className={`flex items-center gap-2 py-2.5 px-3 border-b-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400"
                    : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
