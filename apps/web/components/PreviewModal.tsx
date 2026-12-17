"use client";

import { useEffect, useState } from "react";
import { FiDownload } from "react-icons/fi";
import { isUnsafeInlineFile } from "@ofikur-cloud/shared";

import Modal from "./Modal";
import { formatBytes } from "@/lib/format";

export interface PreviewTarget {
  id: string;
  name: string;
  mime_type: string;
  media_kind: string;
  size_bytes: number;
  source?: "file" | "transfer" | "channel";
  channelId?: string;
}

function buildPreviewEndpoint(target: PreviewTarget, inline: boolean): string {
  const query = inline ? "?inline=true" : "";
  if (target.source === "transfer") {
    return `/api/transfers/${target.id}/download-token${query}`;
  }
  if (target.source === "channel" && target.channelId) {
    return `/api/channels/${target.channelId}/posts/${target.id}/download-token${query}`;
  }
  return `/api/files/${target.id}/download-token${query}`;
}

interface PreviewModalProps {
  target: PreviewTarget | null;
  onClose: () => void;
}

export default function PreviewModal({ target, onClose }: PreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setStreamUrl(null);
      setTextContent(null);
      setError(null);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      setStreamUrl(null);
      setTextContent(null);

      try {
        const endpoint = buildPreviewEndpoint(target, true);

        const res = await fetch(endpoint, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.url) {
          throw new Error(json.message ?? "Gagal menyiapkan pratinjau.");
        }

        if (cancelled) return;
        setStreamUrl(json.url);

        const isSafeText =
          !isUnsafeInlineFile(target.name, target.mime_type) &&
          (target.mime_type.startsWith("text/") ||
            target.mime_type === "application/json") &&
          target.size_bytes <= 2 * 1024 * 1024;

        if (isSafeText) {
          const textRes = await fetch(json.url);
          if (textRes.ok && !cancelled) {
            setTextContent(await textRes.text());
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Pratinjau tidak dapat dimuat.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [target]);

  const handleDownloadOriginal = async () => {
    if (!target) return;
    const endpoint = buildPreviewEndpoint(target, false);

    const res = await fetch(endpoint, { cache: "no-store" });
    const json = await res.json();
    if (res.ok && json.url) {
      window.location.assign(json.url);
    }
  };

  const unsafeInline = target
    ? isUnsafeInlineFile(target.name, target.mime_type)
    : false;

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target?.name ?? "Pratinjau"}
      maxWidthClass="max-w-4xl"
    >
      {target && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
            <span>
              {formatBytes(target.size_bytes)} · {target.mime_type}
            </span>
            <button
              type="button"
              onClick={() => void handleDownloadOriginal()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <FiDownload size={16} />
              <span>Download Asli</span>
            </button>
          </div>

          {loading && (
            <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 p-6 text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
              Mendekripsi dan menyiapkan pratinjau file...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400">
              {error}
            </div>
          )}

          {!loading && !error && streamUrl && (
            <div className="overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900">
              {unsafeInline ? (
                <div className="p-6 text-center text-sm text-neutral-700 dark:text-neutral-300">
                  File bertipe HTML/SVG/Script tidak dirender langsung demi
                  keamanan. Gunakan tombol Download Asli di atas.
                </div>
              ) : target.media_kind === "photo" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={streamUrl}
                  alt={target.name}
                  className="mx-auto max-h-[68vh] w-auto object-contain"
                />
              ) : target.media_kind === "video" ? (
                <video src={streamUrl} controls className="max-h-[68vh] w-full" />
              ) : target.media_kind === "audio" ? (
                <div className="p-6">
                  <audio src={streamUrl} controls className="w-full" />
                </div>
              ) : target.mime_type === "application/pdf" ? (
                <iframe
                  src={streamUrl}
                  title={target.name}
                  className="h-[70vh] w-full"
                />
              ) : textContent !== null ? (
                <pre className="max-h-[68vh] overflow-auto p-4 font-mono text-xs leading-relaxed text-neutral-900 dark:text-neutral-100">
                  {textContent}
                </pre>
              ) : (
                <div className="p-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
                  Pratinjau langsung belum tersedia untuk tipe file ini. Gunakan
                  tombol Download Asli di atas.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
