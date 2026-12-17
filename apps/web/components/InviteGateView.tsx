"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiCheckCircle,
  FiClock,
  FiKey,
  FiLogOut,
  FiRefreshCw,
  FiSend,
  FiXCircle,
} from "react-icons/fi";

import OAuthButtons from "@/components/OAuthButtons";
import { toast } from "@/lib/toastStore";
import { useCloudSession } from "@/lib/useCloudSession";

interface InviteGateViewProps {
  initialCode?: string;
}

export default function InviteGateView({ initialCode = "" }: InviteGateViewProps) {
  const router = useRouter();
  const {
    loading,
    authenticated,
    invited,
    identity,
    accessRequest,
    refresh,
  } = useCloudSession();
  const [code, setCode] = useState(initialCode);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestSavedMsg, setRequestSavedMsg] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showInviteInput, setShowInviteInput] = useState(Boolean(initialCode));
  const autoSubmittedRef = useRef(false);
  const syncedReasonRef = useRef<string | null>(null);

  useEffect(() => {
    const nextReason = accessRequest?.reason ?? null;
    if (nextReason && syncedReasonRef.current !== nextReason) {
      syncedReasonRef.current = nextReason;
      setReason(nextReason);
    }
  }, [accessRequest?.reason]);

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
        toast.success("Undangan diterima! Selamat datang di CloudODev.");
        router.replace("/home");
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

  const handleSubmitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRequest(true);
    setRequestSavedMsg(null);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/auth/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal mengirim permintaan akses.");
      }
      await refresh();
      setRequestSavedMsg("Permintaan akses telah dikirim ke admin CloudODev.");
      toast.success("Permintaan akses dikirim ke admin CloudODev.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal mengirim permintaan akses.",
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  useEffect(() => {
    if (loading) return;
    if (authenticated && invited) {
      router.replace("/home");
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
        Memeriksa status akses...
      </main>
    );
  }

  const isRejected = accessRequest?.status === "rejected";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8fafd] px-4 py-10 text-neutral-900 dark:bg-[#121212] dark:text-neutral-100">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#18181b] sm:p-8">
        <div className="flex items-center gap-2.5">
          <FiKey size={20} className="text-blue-600 dark:text-blue-400" />
          <h1 className="text-lg font-semibold">Permintaan Akses CloudODev</h1>
        </div>

        {!authenticated ? (
          <div className="space-y-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Masuk terlebih dahulu untuk meminta persetujuan admin atau mengaktifkan kode undangan{" "}
              {initialCode ? (
                <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs dark:bg-neutral-800">
                  {initialCode}
                </code>
              ) : (
                "Anda"
              )}
              .
            </p>
            <OAuthButtons callbackUrl={callbackUrl} verb="Lanjut" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Status Card */}
            <div
              className={`rounded-xl border p-4 text-xs ${
                isRejected
                  ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                  : "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {isRejected ? (
                  <FiXCircle size={18} className="mt-0.5 shrink-0" />
                ) : (
                  <FiClock size={18} className="mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">
                    {isRejected
                      ? "Permintaan akses Anda ditolak admin"
                      : "Menunggu persetujuan admin (ACC)"}
                  </p>
                  <p className="opacity-90">
                    Akun: <span className="font-medium">{identity?.email}</span>
                  </p>
                  {accessRequest?.admin_note && (
                    <p className="pt-1">
                      Catatan admin: <strong>{accessRequest.admin_note}</strong>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Request Access Form */}
            <form onSubmit={handleSubmitAccessRequest} className="space-y-3">
              <div>
                <label
                  htmlFor="access-reason"
                  className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Catatan / Alasan ke Admin (opsional)
                </label>
                <textarea
                  id="access-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Mis. Saya rekan tim desain, mohon izin akses CloudODev."
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
              </div>

              {requestSavedMsg && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <FiCheckCircle size={14} />
                  <span>{requestSavedMsg}</span>
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={submittingRequest}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <FiSend size={14} />
                  <span>
                    {submittingRequest
                      ? "Mengirim..."
                      : isRejected
                        ? "Ajukan Ulang Akses"
                        : "Kirim / Perbarui Request"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                >
                  <FiRefreshCw size={14} />
                  <span>Cek Status</span>
                </button>
              </div>
            </form>

            {/* Optional Invite Code Section */}
            <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
              {!showInviteInput ? (
                <button
                  type="button"
                  onClick={() => setShowInviteInput(true)}
                  className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  Sudah punya kode undangan? Masukkan kode di sini
                </button>
              ) : (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitInviteCode(code);
                  }}
                >
                  <label
                    htmlFor="invite-code"
                    className="block text-xs font-medium text-neutral-800 dark:text-neutral-200"
                  >
                    Kode Undangan
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="invite-code"
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Contoh: A1B2C3D4"
                      autoComplete="off"
                      className="min-h-[42px] flex-1 rounded-lg border border-neutral-300 bg-white px-3 font-mono text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[42px] rounded-lg bg-neutral-900 px-4 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200"
                    >
                      {submitting ? "..." : "Aktifkan"}
                    </button>
                  </div>
                </form>
              )}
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
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 px-4 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <FiLogOut size={14} />
              <span>Keluar / Ganti Akun</span>
            </button>
          </div>
        )}

        <footer className="border-t border-neutral-200 pt-3 text-center text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          <Link href="/privacy" className="hover:underline">
            Kebijakan Privasi
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="hover:underline">
            Ketentuan Layanan
          </Link>
        </footer>
      </div>
    </main>
  );
}
