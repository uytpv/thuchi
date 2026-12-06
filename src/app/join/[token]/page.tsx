import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinClient } from "@/components/JoinClient";

export const metadata: Metadata = {
  title: "Tham gia nhà | THU CHI",
  description: "Mở link mời, đặt PIN và vào sổ thu chi của gia đình.",
};

function JoinFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-zinc-100 to-blue-50 p-4 dark:from-zinc-950 dark:to-indigo-950">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-2xl text-white shadow-lg shadow-blue-500/20">
          💶
        </div>
        <p className="mt-4 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          Đang mở lời mời…
        </p>
      </div>
    </div>
  );
}

export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<JoinFallback />}>
      <JoinToken params={params} />
    </Suspense>
  );
}

async function JoinToken({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <JoinClient token={token} />;
}
