"use client";

import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { FiLock, FiMoon, FiSun } from "react-icons/fi";
import { FaGithub, FaGoogle } from "react-icons/fa";

import { useThemeMode } from "@/components/Providers";
import { useCloudSession } from "@/lib/useCloudSession";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/drive";
  const { theme, toggleTheme } = useThemeMode();
  const { loading, authenticated, invited } = useCloudSession();

  useEffect(() => {
    if (loading) return;
    if (authenticated && invited) {
      router.replace(callbackUrl);
    } else if (authenticated && !invited) {
      router.replace("/invite");
    }
  }, [authenticated, callbackUrl, invited, loading, router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4 py-10 text-neutral-900 dark:bg-[#121212] dark:text-neutral-100">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#18181b] sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              cloud.ofikur.dev
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Penyimpanan foto, dokumen, dan kirim file antar pengguna.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            {theme === "dark" ? <FiSun size={18} /> : <FiMoon size={18} />}
          </button>
        </div>

        <div className="mb-6 flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
          <FiLock size={14} className="shrink-0" />
          <span>Akses khusus undangan. Masuk dengan akun yang terdaftar atau gunakan kode undangan.</span>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => signIn("google", { callbackUrl })}
            className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181b]"
          >
            <FaGoogle size={16} />
            <span>Masuk dengan Google</span>
          </button>

          <button
            type="button"
            onClick={() => signIn("github", { callbackUrl })}
            className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
          >
            <FaGithub size={16} />
            <span>Masuk dengan GitHub</span>
          </button>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-6 text-sm text-neutral-600 dark:text-neutral-400">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
