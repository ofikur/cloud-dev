"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FiHash } from "react-icons/fi";

import CloudODevLogo from "@/components/CloudODevLogo";
import { useCloudSession } from "@/lib/useCloudSession";

export default function JoinChannelPage({
  params,
}: {
  params: { code: string };
}) {
  const router = useRouter();
  const { loading, authenticated, invited } = useCloudSession();
  const [status, setStatus] = useState<"idle" | "joining" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!authenticated) {
      router.replace(
        `/login?callbackUrl=${encodeURIComponent(`/channels/join/${params.code}`)}`,
      );
      return;
    }
    if (!invited) {
      router.replace("/invite");
      return;
    }

    if (attemptedRef.current) return;
    attemptedRef.current = true;

    const join = async () => {
      setStatus("joining");
      try {
        const res = await fetch("/api/channels/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: params.code }),
        });
        const json = await res.json();
        if (!res.ok || !json.channel) {
          throw new Error(json.message ?? "Gagal bergabung ke channel.");
        }
        router.replace(`/channels?channelId=${json.channel.id}`);
      } catch (err) {
        setStatus("error");
        setErrorMessage(
          err instanceof Error ? err.message : "Tautan undangan tidak valid.",
        );
      }
    };

    void join();
  }, [authenticated, invited, loading, params.code, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8fafd] px-4 py-10 text-neutral-900 dark:bg-[#1b1b1d] dark:text-neutral-100">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-sm dark:border-neutral-800 dark:bg-[#131314]">
        <div className="mb-4 flex justify-center">
          <CloudODevLogo size="md" />
        </div>
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
          <FiHash size={22} />
        </div>
        {status === "error" ? (
          <div className="space-y-4">
            <h1 className="text-base font-semibold">Tidak Dapat Bergabung</h1>
            <p className="text-sm text-red-700 dark:text-red-400">
              {errorMessage}
            </p>
            <Link
              href="/channels"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Ke Daftar Channel
            </Link>
          </div>
        ) : (
          <div className="space-y-1">
            <h1 className="text-base font-semibold">Bergabung ke Channel...</h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Memverifikasi kode undangan channel Anda.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
