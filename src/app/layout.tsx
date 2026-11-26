import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Thu Chi Gia Đình & Quán | Quản Lý Dòng Tiền & Dự Báo 24/7",
  description: "Hệ thống quản lý tài chính độc lập và gộp gia đình, dự báo dòng tiền 7, 15, 30 ngày, cảnh báo thâm hụt số dư.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="h-full">
      <body className="min-h-full flex flex-col font-sans antialiased bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
        {children}
      </body>
    </html>
  );
}
