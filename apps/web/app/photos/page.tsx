"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiDownload, FiHash, FiImage, FiLink, FiSend, FiUpload } from "react-icons/fi";
import { CloudFileItem } from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import PreviewModal, { PreviewTarget } from "@/components/PreviewModal";
import SendToChannelModal from "@/components/SendToChannelModal";
import SendTransferModal from "@/components/SendTransferModal";
import ShareLinkModal from "@/components/ShareLinkModal";
import { downloadFromTokenEndpoint } from "@/lib/clientActions";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { formatBytes, formatMonthHeading } from "@/lib/format";
import { useUploadStore } from "@/lib/uploadStore";

interface PhotoRow extends CloudFileItem {
  thumbnail_url?: string | null;
}

export default function PhotosPage() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { enqueueFiles, revision } = useUploadStore();
  const cachedPhotos = getCachedData<PhotoRow[]>("photos:all");
  const [photos, setPhotos] = useState<PhotoRow[]>(cachedPhotos ?? []);
  const [loading, setLoading] = useState(!cachedPhotos);
  const [error, setError] = useState<string | null>(null);

  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [sendTarget, setSendTarget] = useState<{ id: string; name: string } | null>(null);
  const [channelTarget, setChannelTarget] = useState<{ id: string; name: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<{ id: string; name: string } | null>(null);

  const loadPhotos = useCallback(async () => {
    const existing = getCachedData<PhotoRow[]>("photos:all");
    if (existing) {
      setPhotos(existing);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch("/api/files?mediaKind=photo", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal memuat galeri foto.");
      }
      const rows: PhotoRow[] = json.files ?? [];
      setCachedData("photos:all", rows);
      setPhotos(rows);
    } catch (err) {
      if (!existing) {
        setError(err instanceof Error ? err.message : "Gagal memuat galeri.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos, revision]);

  const grouped = useMemo(() => {
    const map = new Map<string, PhotoRow[]>();
    for (const photo of photos) {
      const key = formatMonthHeading(photo.taken_at || photo.created_at);
      const list = map.get(key) ?? [];
      list.push(photo);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [photos]);

  const handleDownload = async (id: string) => {
    const name = photos.find((p) => p.id === id)?.name;
    await downloadFromTokenEndpoint(
      `/api/files/${id}/download-token`,
      name ? `Mengunduh "${name}"...` : "Mengunduh foto...",
    );
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            if (picked.length > 0) {
              enqueueFiles(picked, null);
              e.target.value = "";
            }
          }}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Galeri Foto</h1>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              Foto disimpan dalam kualitas asli tanpa kompresi Telegram.
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <FiUpload size={16} />
            <span>Upload Foto</span>
          </button>
        </div>

        {loading && (
          <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#18181b] dark:text-neutral-400">
            Memuat galeri foto...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/60 dark:bg-red-950/40">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
            <button
              type="button"
              onClick={loadPhotos}
              className="mt-3 min-h-[44px] rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-[#18181b] dark:text-red-300"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!loading && !error && photos.length === 0 && (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-700 dark:bg-[#18181b]">
            <p className="text-sm font-medium">Belum ada foto tersimpan.</p>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              Unggah foto dari galeri perangkat Anda untuk melihat tampilan
              timeline di sini.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
            >
              <FiUpload size={16} />
              <span>Upload Foto Pertama</span>
            </button>
          </div>
        )}

        {!loading &&
          !error &&
          grouped.map(([monthLabel, groupPhotos]) => (
            <section key={monthLabel} className="space-y-3">
              <h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                {monthLabel} ({groupPhotos.length})
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {groupPhotos.map((photo) => (
                  <article
                    key={photo.id}
                    className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#18181b]"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewTarget(photo)}
                      className="block aspect-square w-full overflow-hidden bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-neutral-900"
                    >
                      {photo.thumbnail_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photo.thumbnail_url}
                          alt={photo.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-neutral-500">
                          <FiImage size={28} />
                        </div>
                      )}
                    </button>
                    <div className="space-y-2 p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-neutral-900 dark:text-neutral-100">
                          {photo.name}
                        </p>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                          {formatBytes(photo.size_bytes)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDownload(photo.id)}
                          aria-label={`Download ${photo.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          <FiDownload size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setChannelTarget({ id: photo.id, name: photo.name })
                          }
                          aria-label={`Kirim ${photo.name} ke channel`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400 dark:hover:bg-blue-950/40"
                        >
                          <FiHash size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSendTarget({ id: photo.id, name: photo.name })
                          }
                          aria-label={`Kirim ${photo.name} ke user`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          <FiSend size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setShareTarget({ id: photo.id, name: photo.name })
                          }
                          aria-label={`Bagikan link ${photo.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          <FiLink size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
      </div>

      <PreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
      <SendTransferModal
        file={sendTarget}
        onClose={() => setSendTarget(null)}
      />
      <SendToChannelModal
        file={channelTarget}
        onClose={() => setChannelTarget(null)}
      />
      <ShareLinkModal
        file={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </AppShell>
  );
}
