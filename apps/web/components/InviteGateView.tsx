"use client";

import { signIn, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { FiKey, FiLogOut } from "react-icons/fi";
import { FaGithub, FaGoogle } from "react-icons/fa";

import { useCloudSession } from "@/lib/useCloudSession";

interface InviteGateViewProps {
  initialCode?: string;
}

export default function InviteGateView({ initialCode = "" }: InviteGateViewProps) {
  const router = useRouter();
  const { loading, authenticated, invited, identity, refresh } = useCloudSession();
  const [code, setCode] = useState(initialCode);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const autoSubmittedRef = useRef(false);

  const submitInviteCode = useCallback(
    async (targetCode: string) => {
      const cleaned = targetCode.trim();
      if (!cleaned) {
        setErrorMessage("Masukkan kode undangan terlebih dahulu.");
        return;
      }

      setSubmitting(true);
      setErrorMessage(null);
      try {
        const res = await fetch("/api/auth/accept-invite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: cleaned }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.message ?? "Kode undangan tidak valid.");
        }
        await refresh();
        router.replace("/drive");
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Gagal memverifikasi undangan.",
        );
      } finally {
        setSubmitting(false);
      }
    },
    [refresh, router],
  );

  useEffect(() => {
    if (loading) return;
    if (authenticated && invited) {
      router.replace("/drive");
      return;
    }
    if (authenticated && !invited && initialCode && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void submitInviteCode(initialCode);
    }
  }, [authenticated, initialCode, invited, loading, router, submitInviteCode]);

  const callbackUrl = initialCode ? `/invite/${initialCode}` : "/invite";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-sm text-neutral-600 dark:text-neutral-400">
        Memeriksa status undangan...
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fafafa] px-4 py-10 text-neutral-900 dark:bg-[#121212] dark:text-neutral-100">
      <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#18181b] sm:p-8">
        <div className="mb-5 flex items-center gap-2.5">
          <FiKey size={20} className="text-blue-600 dark:text-blue-400" />
          <h1 className="text-lg font-semibold">Aktivasi Undangan</h1>
        </div>

        {!authenticated ? (
          <div className="space-y-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Masuk terlebih dahulu menggunakan akun Google atau GitHub untuk
              mengaktifkan kode undangan{" "}
              {initialCode ? (
                <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs dark:bg-neutral-800">
                  {initialCode}
                </code>
              ) : (
                "Anda"
              )}
              .
            </p>
            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl })}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <FaGoogle size={16} />
              <span>Lanjut dengan Google</span>
            </button>
            <button
              type="button"
              onClick={() => signIn("github", { callbackUrl })}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              <FaGithub size={16} />
              <span>Lanjut dengan GitHub</span>
            </button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submitInviteCode(code);
            }}
          >
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Anda masuk sebagai{" "}
              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                {identity?.email}
              </span>
              . Masukkan kode undangan dari admin untuk membuka akses cloud.
            </p>

            <div>
              <label
                htmlFor="invite-code"
                className="mb-1.5 block text-sm font-medium text-neutral-800 dark:text-neutral-200"
              >
                Kode Undangan
              </label>
              <input
                id="invite-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Contoh: A1B2C3D4"
                autoComplete="off"
                className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 font-mono text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
              />
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {submitting ? "Memverifikasi..." : "Aktifkan Akses"}
            </button>

            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <FiLogOut size={15} />
              <span>Ganti Akun</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
