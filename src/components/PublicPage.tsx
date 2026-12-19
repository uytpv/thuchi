import React from "react";
import Link from "next/link";

/** Khung chung cho các trang công khai: giới thiệu, điều khoản, bảo mật. */
export function PublicPage({
  title,
  subtitle,
  updatedAt,
  children,
}: {
  title: string;
  subtitle?: string;
  updatedAt?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="border-b border-zinc-200 bg-white/90 dark:border-zinc-800 dark:bg-zinc-900/90">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 sm:px-6">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-lg text-white shadow-md shadow-blue-500/20">
              💶
            </span>
            <span>
              <span className="block text-sm font-bold leading-tight">THU CHI</span>
              <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                Sổ thu chi gia đình
              </span>
            </span>
          </Link>
          <nav className="flex items-center gap-0.5 text-sm font-semibold text-zinc-600 dark:text-zinc-300 sm:gap-1">
            <Link
              href="/gioi-thieu"
              className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-zinc-100 hover:text-blue-600 dark:hover:bg-zinc-800 dark:hover:text-blue-400"
            >
              Giới thiệu
            </Link>
            <Link
              href="/dieu-khoan"
              className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-zinc-100 hover:text-blue-600 dark:hover:bg-zinc-800 dark:hover:text-blue-400"
            >
              Điều khoản
            </Link>
            <Link
              href="/bao-mat"
              className="inline-flex min-h-11 items-center rounded-lg px-3 hover:bg-zinc-100 hover:text-blue-600 dark:hover:bg-zinc-800 dark:hover:text-blue-400"
            >
              Bảo mật
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
          THU CHI
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && (
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
            {subtitle}
          </p>
        )}
        {updatedAt && (
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Cập nhật lần cuối: {updatedAt}</p>
        )}

        <div className="prose-thuchi mt-6 space-y-5 text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
          {children}
        </div>

        <div className="mt-10 rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          <p>
            Cần hỗ trợ hoặc muốn xoá dữ liệu? Liên hệ người đã gửi lời mời cho bạn, hoặc dùng mục{" "}
            <strong className="font-semibold text-zinc-700 dark:text-zinc-200">
              Cài đặt → Tải dữ liệu / Xoá nhà
            </strong>{" "}
            trong ứng dụng.
          </p>
        </div>
      </main>

      <footer className="border-t border-zinc-200 py-5 dark:border-zinc-800">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400 sm:px-6">
          <p>© 2026 THU CHI</p>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center px-2 font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Về trang chủ
          </Link>
        </div>
      </footer>
    </div>
  );
}
