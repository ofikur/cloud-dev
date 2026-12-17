"use client";

import { FiCheckCircle, FiRefreshCw, FiXCircle } from "react-icons/fi";

import { formatBytes } from "@/lib/format";
import { useUploadStore } from "@/lib/uploadStore";

export default function UploadQueueDrawer() {
  const { items, retryItem, clearCompleted } = useUploadStore();
  if (items.length === 0) return null;

  const doneCount = items.filter((item) => item.status === "done").length;

  return (
    <section
      aria-label="Antrean upload"
      className="fixed bottom-16 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-neutral-200 bg-white p-3.5 shadow-lg dark:border-neutral-800 dark:bg-[#18181b] lg:bottom-5"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          Upload ({doneCount}/{items.length})
        </p>
        {doneCount > 0 && (
          <button
            type="button"
            onClick={clearCompleted}
            className="min-h-[36px] rounded px-2 text-xs font-medium text-blue-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400 dark:hover:bg-neutral-800"
          >
            Bersihkan selesai
          </button>
        )}
      </div>

      <ul className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
        {items.map((item) => {
          const pct =
            item.totalBytes > 0
              ? Math.min(100, Math.round((item.uploadedBytes / item.totalBytes) * 100))
              : 0;

          return (
            <li
              key={item.id}
              className="rounded-lg border border-neutral-200 p-2.5 dark:border-neutral-800"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-medium text-neutral-900 dark:text-neutral-100">
                  {item.file.name}
                </p>
                {item.status === "done" && (
                  <FiCheckCircle
                    size={15}
                    className="shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-label="Selesai"
                  />
                )}
                {item.status === "error" && (
                  <button
                    type="button"
                    onClick={() => retryItem(item.id)}
                    aria-label={`Ulangi upload ${item.file.name}`}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded px-1.5 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <FiRefreshCw size={13} />
                    <span>Ulangi</span>
                  </button>
                )}
              </div>

              {item.status === "error" ? (
                <p className="mt-1 flex items-center gap-1 text-xs text-red-700 dark:text-red-400">
                  <FiXCircle size={12} className="shrink-0" />
                  <span className="truncate">{item.errorMessage || "Gagal"}</span>
                </p>
              ) : (
                <div className="mt-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                    <div
                      className="h-full bg-blue-600 transition-all dark:bg-blue-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400">
                    <span>
                      {item.status === "done"
                        ? "Tersimpan"
                        : item.phase === "hashing"
                          ? "Menghitung checksum..."
                          : item.phase === "thumbnail"
                            ? "Membuat thumbnail..."
                            : item.phase === "finalizing"
                              ? "Menyelesaikan..."
                              : `Chunk ${item.completedChunks}/${item.totalChunks}`}
                    </span>
                    <span>
                      {formatBytes(item.uploadedBytes)} / {formatBytes(item.totalBytes)}
                    </span>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
