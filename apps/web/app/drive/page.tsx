"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiChevronRight,
  FiDownload,
  FiEdit2,
  FiEye,
  FiFile,
  FiFolder,
  FiFolderPlus,
  FiHome,
  FiLink,
  FiSearch,
  FiSend,
  FiStar,
  FiTrash2,
  FiUpload,
} from "react-icons/fi";
import { CloudFileItem, FolderItem } from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import Modal from "@/components/Modal";
import PreviewModal, { PreviewTarget } from "@/components/PreviewModal";
import SendTransferModal from "@/components/SendTransferModal";
import ShareLinkModal from "@/components/ShareLinkModal";
import { formatBytes, formatDateTime } from "@/lib/format";
import { useUploadStore } from "@/lib/uploadStore";

interface DriveFileRow extends CloudFileItem {
  thumbnail_url?: string | null;
}

export default function DrivePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { enqueueFiles, revision } = useUploadStore();

  const [folderId, setFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [files, setFiles] = useState<DriveFileRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [starredOnly, setStarredOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [renameTarget, setRenameTarget] = useState<{
    kind: "file" | "folder";
    id: string;
    name: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [sendTarget, setSendTarget] = useState<{ id: string; name: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<{ id: string; name: string } | null>(null);

  const loadDrive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const folderUrl = folderId
        ? `/api/folders?parentId=${encodeURIComponent(folderId)}`
        : "/api/folders";

      const fileParams = new URLSearchParams();
      if (starredOnly) fileParams.set("starred", "true");
      else if (searchQuery.trim()) fileParams.set("q", searchQuery.trim());
      else if (folderId) fileParams.set("folderId", folderId);

      const [folderRes, fileRes] = await Promise.all([
        fetch(folderUrl, { cache: "no-store" }),
        fetch(`/api/files?${fileParams.toString()}`, { cache: "no-store" }),
      ]);

      const [folderJson, fileJson] = await Promise.all([
        folderRes.json(),
        fileRes.json(),
      ]);

      if (!folderRes.ok || !fileRes.ok) {
        throw new Error(
          folderJson.message ?? fileJson.message ?? "Gagal memuat isi Drive.",
        );
      }

      setFolders(folderJson.folders ?? []);
      setBreadcrumbs(folderJson.breadcrumbs ?? []);
      setFiles(fileJson.files ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat Drive.");
    } finally {
      setLoading(false);
    }
  }, [folderId, searchQuery, starredOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDrive();
    }, searchQuery ? 200 : 0);
    return () => clearTimeout(timer);
  }, [loadDrive, revision, searchQuery]);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    try {
      const res = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFolderName.trim(), parentId: folderId }),
      });
      if (res.ok) {
        setNewFolderName("");
        setNewFolderOpen(false);
        await loadDrive();
      }
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const url =
      renameTarget.kind === "folder"
        ? `/api/folders/${renameTarget.id}`
        : `/api/files/${renameTarget.id}`;

    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    if (res.ok) {
      setRenameTarget(null);
      await loadDrive();
    }
  };

  const handleToggleStar = async (file: DriveFileRow) => {
    const res = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: !file.is_starred }),
    });
    if (res.ok) {
      setFiles((prev) =>
        prev.map((item) =>
          item.id === file.id ? { ...item, is_starred: !file.is_starred } : item,
        ),
      );
    }
  };

  const handleTrashItem = async (kind: "file" | "folder", id: string) => {
    const url = kind === "folder" ? `/api/folders/${id}` : `/api/files/${id}`;
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isTrashed: true }),
    });
    if (res.ok) {
      await loadDrive();
    }
  };

  const handleDirectDownload = async (fileId: string) => {
    const res = await fetch(`/api/files/${fileId}/download-token`, {
      cache: "no-store",
    });
    const json = await res.json();
    if (res.ok && json.url) {
      window.location.assign(json.url);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingOver(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length > 0) {
      enqueueFiles(dropped, folderId);
    }
  };

  const showingFiltered = Boolean(searchQuery.trim() || starredOnly);

  return (
    <AppShell activeFolderId={folderId}>
      <div
        className="relative space-y-5"
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingOver(true);
        }}
        onDragLeave={() => setDraggingOver(false)}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            if (picked.length > 0) {
              enqueueFiles(picked, folderId);
              e.target.value = "";
            }
          }}
        />

        {draggingOver && (
          <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-600/15 backdrop-blur-[1px]">
            <div className="rounded-xl border-2 border-dashed border-blue-600 bg-white px-8 py-6 text-center shadow-lg dark:bg-[#18181b]">
              <p className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Lepaskan file untuk langsung mengunggah
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                File dienkripsi otomatis sebelum disimpan ke Telegram
              </p>
            </div>
          </div>
        )}

        {/* Header & Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Drive</h1>
            <nav aria-label="Breadcrumb folder" className="mt-1 flex flex-wrap items-center gap-1 text-xs text-neutral-600 dark:text-neutral-400">
              <button
                type="button"
                onClick={() => {
                  setStarredOnly(false);
                  setSearchQuery("");
                  setFolderId(null);
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded px-1.5 hover:bg-neutral-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-neutral-800"
              >
                <FiHome size={13} />
                <span>Root</span>
              </button>
              {breadcrumbs.map((crumb) => (
                <span key={crumb.id} className="inline-flex items-center gap-1">
                  <FiChevronRight size={13} />
                  <button
                    type="button"
                    onClick={() => {
                      setStarredOnly(false);
                      setSearchQuery("");
                      setFolderId(crumb.id);
                    }}
                    className="min-h-[32px] rounded px-1.5 hover:bg-neutral-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-neutral-800"
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-800 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#18181b] dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <FiFolderPlus size={16} />
              <span>Folder Baru</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <FiUpload size={16} />
              <span>Upload</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <FiSearch
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama dokumen atau foto..."
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#18181b] dark:text-neutral-100"
            />
          </div>
          <button
            type="button"
            onClick={() => setStarredOnly((v) => !v)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              starredOnly
                ? "border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300"
                : "border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#18181b] dark:text-neutral-200 dark:hover:bg-neutral-800"
            }`}
          >
            <FiStar size={15} />
            <span>Berbintang</span>
          </button>
        </div>

        {/* Data States */}
        {loading && (
          <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#18181b] dark:text-neutral-400">
            Memuat daftar folder dan file...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/60 dark:bg-red-950/40">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
            <button
              type="button"
              onClick={loadDrive}
              className="mt-3 min-h-[44px] rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-[#18181b] dark:text-red-300"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!loading && !error && (showingFiltered ? files.length === 0 : folders.length === 0 && files.length === 0) && (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-700 dark:bg-[#18181b]">
            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              {showingFiltered
                ? "Tidak ada file yang cocok dengan pencarian atau filter."
                : "Folder ini masih kosong."}
            </p>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              {showingFiltered
                ? "Coba kata kunci lain atau matikan filter berbintang."
                : "Seret dan lepas file ke halaman ini, atau klik tombol Upload untuk menyimpan dokumen atau foto."}
            </p>
            {!showingFiltered && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <FiUpload size={16} />
                  <span>Upload File Pertama</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewFolderOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                >
                  <FiFolderPlus size={16} />
                  <span>Buat Folder</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Folders Grid */}
        {!loading && !error && !showingFiltered && folders.length > 0 && (
          <section aria-label="Daftar folder" className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
              Folder
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#18181b]"
                >
                  <button
                    type="button"
                    onClick={() => setFolderId(folder.id)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 text-left hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:text-blue-400"
                  >
                    <FiFolder
                      size={18}
                      className="shrink-0 text-blue-600 dark:text-blue-400"
                    />
                    <span className="truncate text-sm font-medium">{folder.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget({
                          kind: "folder",
                          id: folder.id,
                          name: folder.name,
                        });
                        setRenameValue(folder.name);
                      }}
                      aria-label={`Ubah nama folder ${folder.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-400 dark:hover:bg-neutral-800"
                    >
                      <FiEdit2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTrashItem("folder", folder.id)}
                      aria-label={`Pindahkan folder ${folder.name} ke sampah`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <FiTrash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Files List (Reflows cleanly across mobile & desktop) */}
        {!loading && !error && files.length > 0 && (
          <section aria-label="Daftar file" className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
              File ({files.length})
            </h2>
            <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewTarget(file)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {file.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={file.thumbnail_url}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                        <FiFile size={18} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                        {file.name}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                        {formatBytes(file.size_bytes)} · {formatDateTime(file.created_at)}
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewTarget(file)}
                      aria-label={`Preview ${file.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <FiEye size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDirectDownload(file.id)}
                      aria-label={`Download ${file.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <FiDownload size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSendTarget({ id: file.id, name: file.name })}
                      aria-label={`Kirim ${file.name} ke user lain`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <FiSend size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareTarget({ id: file.id, name: file.name })}
                      aria-label={`Bagikan link ${file.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <FiLink size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleStar(file)}
                      aria-label={
                        file.is_starred
                          ? `Hapus bintang ${file.name}`
                          : `Beri bintang ${file.name}`
                      }
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-neutral-800 ${
                        file.is_starred
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <FiStar size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget({
                          kind: "file",
                          id: file.id,
                          name: file.name,
                        });
                        setRenameValue(file.name);
                      }}
                      aria-label={`Ubah nama ${file.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    >
                      <FiEdit2 size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTrashItem("file", file.id)}
                      aria-label={`Pindahkan ${file.name} ke sampah`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <FiTrash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Create Folder Modal */}
      <Modal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title="Buat Folder Baru"
      >
        <form onSubmit={handleCreateFolder} className="space-y-4">
          <div>
            <label htmlFor="folder-name" className="mb-1.5 block text-sm font-medium">
              Nama Folder
            </label>
            <input
              id="folder-name"
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Mis. Dokumen Kuliah"
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>
          <button
            type="submit"
            disabled={creatingFolder || !newFolderName.trim()}
            className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {creatingFolder ? "Menyimpan..." : "Buat Folder"}
          </button>
        </form>
      </Modal>

      {/* Rename Modal */}
      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Ubah Nama"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <div>
            <label htmlFor="rename-input" className="mb-1.5 block text-sm font-medium">
              Nama Baru
            </label>
            <input
              id="rename-input"
              type="text"
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>
          <button
            type="submit"
            disabled={!renameValue.trim()}
            className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Simpan Perubahan
          </button>
        </form>
      </Modal>

      <PreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
      <SendTransferModal
        file={sendTarget}
        onClose={() => setSendTarget(null)}
      />
      <ShareLinkModal
        file={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </AppShell>
  );
}
