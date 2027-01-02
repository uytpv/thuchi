import React from "react";
import { Plus, UserPlus, Upload } from "lucide-react";
import { FamilyMember } from "./LoginModal";

interface NavbarProps {
  activeTab: "dashboard" | "transactions" | "recurring" | "accounts" | "settings";
  setActiveTab: (tab: "dashboard" | "transactions" | "recurring" | "accounts" | "settings") => void;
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
    <>
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface)]/95 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3 sm:h-16">
          {/* Thương hiệu */}
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent)]"
            />
            <div className="min-w-0">
              <h1 className="whitespace-nowrap text-base font-bold tracking-tight text-[var(--foreground)] sm:text-lg">
                THU CHI
              </h1>
            </div>
          </div>

          {/* Cụm tài khoản & Hành động */}
          <div className="flex shrink-0 items-center gap-2">
            {currentUser && (
              <button
                type="button"
                onClick={onSwitchUser}
                title="Đăng xuất khỏi thiết bị này"
                className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-zinc-200/70 dark:hover:bg-zinc-800 sm:px-3"
              >
                <span className="max-w-[84px] truncate font-semibold sm:max-w-[130px]">
                  {currentUser.name}
                </span>
                <span className="hidden text-xs text-[var(--muted)] sm:inline">
                  Thoát
                </span>
              </button>
            )}

            {currentUser?.role === "OWNER" && (
              <button
                type="button"
                onClick={onOpenAddMember}
                title="Thêm thành viên"
                aria-label="Thêm thành viên"
                className="flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] sm:min-h-10 sm:min-w-10"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}

            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                title="Nhập sao kê CSV"
                aria-label="Nhập sao kê CSV"
                className="flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--foreground)] sm:min-h-10 sm:min-w-10"
              >
                <Upload className="h-4 w-4" />
              </button>
            )}

            {/* CTA chính: Desktop dùng text rõ ràng, Mobile dùng icon đặc trưng không kèm text */}
            <button
              type="button"
              onClick={onOpenAddModal}
              aria-label="Nhập thu chi"
              className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] px-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-[0.98] sm:px-4"
            >
              <Plus className="h-5 w-5 sm:hidden" />
              <span className="hidden sm:inline">Nhập thu chi</span>
            </button>
          </div>
        </div>

        {/* Tab navigation — Desktop */}
        <nav className="hidden gap-6 border-t border-[var(--border-subtle)] sm:flex">
          {[
            { id: "dashboard", label: "Tổng quan" },
            { id: "transactions", label: "Sổ giao dịch" },
            { id: "recurring", label: "Khoản định kỳ" },
            { id: "accounts", label: "Ví" },
            { id: "settings", label: "Cài đặt" },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`shrink-0 whitespace-nowrap border-b-2 py-2.5 text-sm transition-colors ${
                  isActive
                    ? "border-[var(--accent)] font-semibold text-[var(--accent)]"
                    : "border-transparent font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Bộ lọc ví theo thành viên */}
        <div className="py-2">
          <div className="flex items-center gap-2 sm:hidden">
            <label
              htmlFor="owner-filter-mobile"
              className="shrink-0 text-xs font-medium text-[var(--muted)]"
            >
              Xem ví
            </label>
            <select
              id="owner-filter-mobile"
              value={ownerSelectValue}
              onChange={(e) => setSelectedOwner(e.target.value)}
              className="min-h-10 min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-sm font-medium text-[var(--foreground)]"
            >
              <option value="ALL">Gộp chung (cả nhà)</option>
              {members.map((m) => (
                <option key={m.id} value={m.username}>
                  {m.name.replace("Anh ", "").replace("Chị ", "")}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden items-center gap-2 overflow-x-auto no-scrollbar sm:flex">
            <span className="shrink-0 text-xs font-medium text-[var(--muted)]">
              Xem ví
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-[var(--surface-subtle)] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setSelectedOwner("ALL")}
                className={`min-h-8 rounded-md px-3 py-1 transition-colors ${
                  selectedOwner === "ALL"
                    ? "bg-[var(--surface)] font-semibold text-[var(--foreground)] shadow-xs"
                    : "text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                Gộp chung
              </button>

              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedOwner(m.username)}
                  className={`min-h-8 rounded-md px-3 py-1 transition-colors ${
                    selectedOwner.toLowerCase() === m.username.toLowerCase()
                      ? "bg-[var(--surface)] font-semibold text-[var(--foreground)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {m.name.replace("Anh ", "").replace("Chị ", "")}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </header>

      {/* Thanh điều hướng dưới màn hình điện thoại */}
      <nav
        aria-label="Điều hướng chính"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm sm:hidden"
      >
        <div className="grid grid-cols-5">
          {[
            { id: "dashboard", label: "Dự báo" },
            { id: "transactions", label: "Giao dịch" },
            { id: "recurring", label: "Định kỳ" },
            { id: "accounts", label: "Ví" },
            { id: "settings", label: "Cài đặt" },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-13 items-center justify-center px-1 py-2 text-xs font-semibold transition-colors ${
                  isActive ? "text-[var(--accent)]" : "text-[var(--muted)]"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent)]"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
