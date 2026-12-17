"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { FiLock, FiMoon, FiSun } from "react-icons/fi";

import CloudODevLogo from "@/components/CloudODevLogo";
import OAuthButtons from "@/components/OAuthButtons";
import { useThemeMode } from "@/components/Providers";
import { useCloudSession } from "@/lib/useCloudSession";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/home";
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
            <h1 className="sr-only">CloudODev</h1>
            <CloudODevLogo size="lg" showSubtitle />
            <p className="mt-2.5 text-sm text-neutral-600 dark:text-neutral-400">
              Penyimpanan foto lossless, dokumen, channel publik, dan kirim antar pengguna.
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
          <span>Akses khusus undangan dan persetujuan admin. Pengguna baru dapat mengajukan request setelah masuk.</span>
        </div>

        <OAuthButtons callbackUrl={callbackUrl} verb="Masuk" />

        <p className="mt-5 border-t border-neutral-200 pt-4 text-center text-[11px] leading-relaxed text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          Dengan masuk, Anda menyetujui{" "}
          <Link href="/terms" className="font-medium text-blue-700 hover:underline dark:text-blue-400">
            Ketentuan Layanan
          </Link>{" "}
          dan{" "}
          <Link href="/privacy" className="font-medium text-blue-700 hover:underline dark:text-blue-400">
            Kebijakan Privasi
          </Link>{" "}
          CloudODev.
        </p>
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
