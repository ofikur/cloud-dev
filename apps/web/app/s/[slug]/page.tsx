"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FiDownload, FiEye, FiFile, FiFlag, FiLock, FiMoon, FiSun } from "react-icons/fi";
import { isUnsafeInlineFile } from "@ofikur-cloud/shared";

import CloudODevLogo from "@/components/CloudODevLogo";
import { useThemeMode } from "@/components/Providers";
import ReportContentModal, { ReportTarget } from "@/components/ReportContentModal";
import { formatBytes, formatDateTime } from "@/lib/format";

interface PublicShareMeta {
  slug: string;
  fileName: string;
  mimeType: string;
  mediaKind: string;
  sizeBytes: number;
  requiresPassword: boolean;
  allowPreview: boolean;
  expiresAt: string | null;
  remainingDownloads: number | null;
}

export default function PublicSharePage({
  params,
}: {
  params: { slug: string };
}) {
  const { theme, toggleTheme } = useThemeMode();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<PublicShareMeta | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public-share/${params.slug}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Link berbagi tidak tersedia.");
      }
      setShare(json.share);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat tautan.");
    } finally {
      setLoading(false);
    }
  }, [params.slug]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const requestFileAccess = async (inline: boolean) => {
    if (!share) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/public-share/${share.slug}/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, inline }),
      });
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.message ?? "Gagal memproses permintaan file.");
      }

      if (inline) {
        setPreviewUrl(json.url);
      } else {
        window.location.assign(json.url);
      }
      void loadMeta();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Gagal mengakses file.");
    } finally {
      setBusy(false);
    }
  };

  const canSafePreview =
    share &&
    share.allowPreview &&
    !isUnsafeInlineFile(share.fileName, share.mimeType) &&
    (share.mediaKind === "photo" ||
      share.mediaKind === "video" ||
      share.mediaKind === "audio" ||
      share.mimeType === "application/pdf");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4 py-10 text-neutral-900 dark:bg-[#121212] dark:text-neutral-100">
      <div className="w-full max-w-xl rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#18181b] sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <CloudODevLogo size="sm" />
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

        {loading && (
          <p className="py-8 text-center text-sm text-neutral-600 dark:text-neutral-400">
            Memuat detail file...
          </p>
        )}

        {!loading && error && (
          <div className="space-y-3 py-6 text-center">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
            <button
              type="button"
              onClick={loadMeta}
              className="min-h-[44px] rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
            >
              Muat Ulang
            </button>
          </div>
        )}

        {!loading && share && (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                <FiFile size={20} />
              </div>
              <div className="min-w-0">
                <h1 className="break-words text-base font-semibold">
                  {share.fileName}
                </h1>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {formatBytes(share.sizeBytes)} · {share.mimeType}
                </p>
                {share.expiresAt && (
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    Kedaluwarsa: {formatDateTime(share.expiresAt)}
                  </p>
                )}
                {share.remainingDownloads !== null && (
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    Sisa kuota unduhan: {share.remainingDownloads} kali
                  </p>
                )}
              </div>
            </div>

            {share.requiresPassword && (
              <div>
                <label
                  htmlFor="share-password"
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-medium"
                >
                  <FiLock size={14} />
                  <span>Password Link</span>
                </label>
                <input
                  id="share-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password untuk membuka file"
                  className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
              </div>
            )}

            {actionError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
              >
                {actionError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestFileAccess(false)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <FiDownload size={16} />
                <span>{busy ? "Memproses..." : "Download File"}</span>
              </button>

              {canSafePreview && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void requestFileAccess(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <FiEye size={16} />
                  <span>Preview</span>
                </button>
              )}
            </div>

            {previewUrl && (
              <div className="overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900">
                {share.mediaKind === "photo" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt={share.fileName}
                    className="mx-auto max-h-[60vh] w-auto object-contain"
                  />
                )}
                {share.mediaKind === "video" && (
                  <video src={previewUrl} controls className="max-h-[60vh] w-full" />
                )}
                {share.mediaKind === "audio" && (
                  <div className="p-4">
                    <audio src={previewUrl} controls className="w-full" />
                  </div>
                )}
                {share.mimeType === "application/pdf" && (
                  <iframe
                    src={previewUrl}
                    title={share.fileName}
                    className="h-[60vh] w-full"
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              <div className="flex items-center gap-2">
                <Link href="/privacy" className="hover:underline">
                  Kebijakan Privasi
                </Link>
                <span>·</span>
                <Link href="/terms" className="hover:underline">
                  Ketentuan Layanan
                </Link>
              </div>
              <button
                type="button"
                onClick={() =>
                  setReportTarget({
                    targetType: "share_link",
                    shareSlug: share.slug,
                    label: share.fileName,
                  })
                }
                className="inline-flex items-center gap-1 font-medium text-red-700 hover:underline dark:text-red-400"
              >
                <FiFlag size={12} />
                <span>Laporkan Konten Sensitif</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <ReportContentModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
    </main>
  );
}
