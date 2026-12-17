"use client";

import { useCallback, useEffect, useState } from "react";
import { FiFile, FiFolder, FiRotateCcw, FiTrash2 } from "react-icons/fi";
import { CloudFileItem, FolderItem, TRASH_RETENTION_DAYS } from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import Modal from "@/components/Modal";
import { mutateWithToast } from "@/lib/clientActions";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { formatBytes, formatDateTime } from "@/lib/format";
import { useCloudSessionStore } from "@/lib/useCloudSession";

export default function TrashPage() {
  const initialTrash = getCachedData<{ folders: FolderItem[]; files: CloudFileItem[] }>("trash:all");
  const [folders, setFolders] = useState<FolderItem[]>(initialTrash?.folders ?? []);
  const [files, setFiles] = useState<CloudFileItem[]>(initialTrash?.files ?? []);
  const [loading, setLoading] = useState(!initialTrash);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<{
    kind: "file" | "folder";
    id: string;
    name: string;
  } | null>(null);

  const loadTrash = useCallback(async () => {
    const existing = getCachedData<{ folders: FolderItem[]; files: CloudFileItem[] }>("trash:all");
    if (existing) {
      setFolders(existing.folders);
      setFiles(existing.files);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [folderRes, fileRes] = await Promise.all([
        fetch("/api/folders?trashed=true", { cache: "no-store" }),
        fetch("/api/files?trashed=true", { cache: "no-store" }),
      ]);
      const [folderJson, fileJson] = await Promise.all([
        folderRes.json(),
        fileRes.json(),
      ]);
      if (!folderRes.ok || !fileRes.ok) {
        throw new Error(
          folderJson.message ?? fileJson.message ?? "Gagal memuat sampah.",
        );
      }
      const nextTrash = {
        folders: folderJson.folders ?? [],
        files: fileJson.files ?? [],
      };
      setCachedData("trash:all", nextTrash);
      setFolders(nextTrash.folders);
      setFiles(nextTrash.files);
    } catch (err) {
      if (!existing) {
        setError(err instanceof Error ? err.message : "Gagal memuat sampah.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrash();
  }, [loadTrash]);

  const handleRestore = async (kind: "file" | "folder", id: string) => {
    setBusyId(id);
    try {
      const targetName =
        kind === "folder"
          ? folders.find((f) => f.id === id)?.name
          : files.find((f) => f.id === id)?.name;
      const url = kind === "folder" ? `/api/folders/${id}` : `/api/files/${id}`;
      const { ok } = await mutateWithToast(
        url,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isTrashed: false }),
        },
        `${kind === "folder" ? "Folder" : "File"} ${targetName ? `"${targetName}" ` : ""}berhasil dipulihkan.`,
        `Gagal memulihkan ${kind === "folder" ? "folder" : "file"}.`,
      );
      if (ok) {
        await loadTrash();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePurge = async () => {
    if (!confirmPurge) return;
    setBusyId(confirmPurge.id);
    try {
      const url =
        confirmPurge.kind === "folder"
          ? `/api/folders/${confirmPurge.id}`
          : `/api/files/${confirmPurge.id}`;
      const { ok } = await mutateWithToast(
        url,
        { method: "DELETE" },
        `${confirmPurge.kind === "folder" ? "Folder" : "File"} "${confirmPurge.name}" dihapus permanen.`,
        "Gagal menghapus permanen.",
      );
      if (ok) {
        setConfirmPurge(null);
        await loadTrash();
        void useCloudSessionStore.getState().fetchSession(true);
      }
    } finally {
      setBusyId(null);
    }
  };

  const isEmpty = folders.length === 0 && files.length === 0;

  return (
    <AppShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Sampah</h1>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
            Item di Sampah akan dihapus permanen secara otomatis setelah{" "}
            {TRASH_RETENTION_DAYS} hari.
          </p>
        </div>

        {loading && (
          <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#18181b] dark:text-neutral-400">
            Memuat daftar sampah...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/60 dark:bg-red-950/40">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
            <button
              type="button"
              onClick={loadTrash}
              className="mt-3 min-h-[44px] rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-700"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!loading && !error && isEmpty && (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-700 dark:bg-[#18181b]">
            <p className="text-sm font-medium">Sampah kosong.</p>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              File dan folder yang Anda hapus dari Drive akan muncul di sini.
            </p>
          </div>
        )}

        {!loading && !error && !isEmpty && (
          <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
            {folders.map((folder) => (
              <div
                key={folder.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <FiFolder
                    size={18}
                    className="shrink-0 text-blue-600 dark:text-blue-400"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{folder.name}</p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Folder · Dihapus {formatDateTime(folder.trashed_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === folder.id}
                    onClick={() => void handleRestore("folder", folder.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                  >
                    <FiRotateCcw size={14} />
                    <span>Pulihkan</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === folder.id}
                    onClick={() =>
                      setConfirmPurge({
                        kind: "folder",
                        id: folder.id,
                        name: folder.name,
                      })
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <FiTrash2 size={14} />
                    <span>Hapus Permanen</span>
                  </button>
                </div>
              </div>
            ))}

            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <FiFile
                    size={18}
                    className="shrink-0 text-neutral-600 dark:text-neutral-400"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {formatBytes(file.size_bytes)} · Dihapus{" "}
                      {formatDateTime(file.trashed_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === file.id}
                    onClick={() => void handleRestore("file", file.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                  >
                    <FiRotateCcw size={14} />
                    <span>Pulihkan</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === file.id}
                    onClick={() =>
                      setConfirmPurge({
                        kind: "file",
                        id: file.id,
                        name: file.name,
                      })
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <FiTrash2 size={14} />
                    <span>Hapus Permanen</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(confirmPurge)}
        onClose={() => setConfirmPurge(null)}
        title="Konfirmasi Hapus Permanen"
      >
        {confirmPurge && (
          <div className="space-y-4">
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              Yakin ingin menghapus permanen{" "}
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                {confirmPurge.name}
              </span>
              ? Tindakan ini mengosongkan kuota dan menghapus data fisik jika
              tidak dipakai pengguna lain.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPurge(null)}
                className="min-h-[44px] rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyId === confirmPurge.id}
                onClick={() => void handlePurge()}
                className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
