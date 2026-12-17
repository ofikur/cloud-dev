"use client";

import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  FiCheck,
  FiChevronDown,
  FiChevronRight,
  FiFolder,
  FiGrid,
  FiInfo,
  FiList,
  FiUpload,
} from "react-icons/fi";
import { FolderItem } from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import DriveFileList, {
  DriveFileRow,
  DriveInspector,
} from "@/components/DriveFileList";
import Modal from "@/components/Modal";
import PreviewModal, { PreviewTarget } from "@/components/PreviewModal";
import SendToChannelModal from "@/components/SendToChannelModal";
import SendTransferModal from "@/components/SendTransferModal";
import ShareLinkModal from "@/components/ShareLinkModal";
import {
  downloadFromTokenEndpoint,
  mutateWithToast,
} from "@/lib/clientActions";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { useUploadStore } from "@/lib/uploadStore";

interface HomeCacheState {
  folders: FolderItem[];
  files: DriveFileRow[];
}

function HomeContent() {
  const router = useRouter();
  const { enqueueFiles, revision } = useUploadStore();
  const cached = getCachedData<HomeCacheState>("home:overview");

  const [folders, setFolders] = useState<FolderItem[]>(cached?.folders ?? []);
  const [files, setFiles] = useState<DriveFileRow[]>(cached?.files ?? []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [filesExpanded, setFilesExpanded] = useState(true);
  const [showInspector, setShowInspector] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [sendTarget, setSendTarget] = useState<{ id: string; name: string } | null>(null);
  const [channelTarget, setChannelTarget] = useState<{ id: string; name: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const update = () => setIsCompactViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const loadHome = useCallback(async () => {
    const existing = getCachedData<HomeCacheState>("home:overview");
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
        fetch("/api/folders?scope=all", { cache: "no-store" }),
        fetch("/api/files?scope=all", { cache: "no-store" }),
      ]);
      const [folderJson, fileJson] = await Promise.all([
        folderRes.json(),
        fileRes.json(),
      ]);
      if (!folderRes.ok || !fileRes.ok) {
        throw new Error(
          folderJson.message ?? fileJson.message ?? "Gagal memuat Beranda.",
        );
      }
      const nextState: HomeCacheState = {
        folders: folderJson.folders ?? [],
        files: fileJson.files ?? [],
      };
      setCachedData("home:overview", nextState);
      setFolders(nextState.folders);
      setFiles(nextState.files);
    } catch (err) {
      if (!existing) {
        setError(err instanceof Error ? err.message : "Gagal memuat Beranda.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHome();
  }, [loadHome, revision]);

  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? folders.filter((f) => f.name.toLowerCase().includes(q))
      : folders;
    return list.slice(0, 8);
  }, [folders, searchQuery]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? files.filter((f) => f.name.toLowerCase().includes(q))
      : files;
    return list.slice(0, 40);
  }, [files, searchQuery]);

  const selectedFile = useMemo(
    () => filteredFiles.find((f) => f.id === selectedFileId) ?? null,
    [filteredFiles, selectedFileId],
  );

  const handleDownload = async (fileId: string) => {
    const name = files.find((f) => f.id === fileId)?.name;
    await downloadFromTokenEndpoint(
      `/api/files/${fileId}/download-token`,
      name ? `Mengunduh "${name}"...` : "Mengunduh file...",
    );
  };

  const handleToggleStar = async (file: DriveFileRow) => {
    const nextStar = !file.is_starred;
    const { ok } = await mutateWithToast(
      `/api/files/${file.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isStarred: nextStar }),
      },
      nextStar
        ? `"${file.name}" ditambahkan ke Berbintang.`
        : `"${file.name}" dihapus dari Berbintang.`,
      "Gagal memperbarui bintang.",
    );
    if (ok) {
      setFiles((prev) =>
        prev.map((item) =>
          item.id === file.id ? { ...item, is_starred: nextStar } : item,
        ),
      );
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextName = renameValue.trim();
    if (!renameTarget || !nextName) return;
    const { ok } = await mutateWithToast(
      `/api/files/${renameTarget.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      },
      `Nama file diubah menjadi "${nextName}".`,
      "Gagal mengubah nama file.",
    );
    if (ok) {
      setRenameTarget(null);
      await loadHome();
    }
  };

  const handleTrashFile = async (id: string) => {
    const name = files.find((f) => f.id === id)?.name;
    const { ok } = await mutateWithToast(
      `/api/files/${id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTrashed: true }),
      },
      name
        ? `File "${name}" dipindahkan ke Sampah.`
        : "File dipindahkan ke Sampah.",
      "Gagal menghapus file.",
    );
    if (ok) {
      if (selectedFileId === id) setSelectedFileId(null);
      await loadHome();
    }
  };

  return (
    <AppShell
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Telusuri di CloudODev"
    >
      <div
        className="flex min-h-full gap-5"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = Array.from(e.dataTransfer.files ?? []);
          if (dropped.length > 0) enqueueFiles(dropped, null);
        }}
      >
        <div className="min-w-0 flex-1 space-y-5">
          {/* Welcome Header Kanan-Kiri */}
          <div className="flex items-center justify-between gap-2">
            <h1 className="truncate text-lg font-medium tracking-tight text-neutral-900 dark:text-neutral-100 sm:text-2xl sm:font-normal">
              Selamat datang di CloudODev
            </h1>
            <button
              type="button"
              onClick={() => {
                setShowInspector((prev) => {
                  const next = !prev;
                  if (next && !selectedFileId && filteredFiles.length > 0) {
                    setSelectedFileId(filteredFiles[0].id);
                  }
                  return next;
                });
              }}
              aria-label="Tampilkan detail item"
              aria-pressed={showInspector}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                showInspector
                  ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                  : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
              }`}
            >
              <FiInfo size={18} />
            </button>
          </div>

          {loading && (
            <div className="rounded-xl border border-neutral-200 bg-[#f8fafd] p-10 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#1b1b1d] dark:text-neutral-400">
              Memuat Beranda...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/60 dark:bg-red-950/40">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">
                {error}
              </p>
              <button
                type="button"
                onClick={loadHome}
                className="mt-3 min-h-[44px] rounded-full border border-red-300 bg-white px-5 text-sm font-medium text-red-700"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {!loading &&
            !error &&
            filteredFolders.length === 0 &&
            filteredFiles.length === 0 && (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-[#f8fafd] px-6 py-12 text-center dark:border-neutral-700 dark:bg-[#1b1b1d]">
                <p className="text-base font-medium">
                  {searchQuery.trim()
                    ? "Tidak ada folder atau file yang cocok."
                    : "CloudODev Anda siap digunakan"}
                </p>
                <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400">
                  {searchQuery.trim()
                    ? "Coba kata kunci pencarian lain."
                    : "Upload file pertama atau buka Drive Saya untuk mulai menata folder."}
                </p>
                {!searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => router.push("/drive")}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    <FiUpload size={16} />
                    <span>Buka Drive Saya</span>
                  </button>
                )}
              </div>
            )}

          {/* Suggested Folders */}
          {!loading && !error && filteredFolders.length > 0 && (
            <section aria-label="Folder yang disarankan" className="space-y-2.5">
              <button
                type="button"
                onClick={() => setFoldersExpanded((v) => !v)}
                className="inline-flex items-center gap-2 text-sm font-medium text-neutral-800 hover:text-neutral-950 dark:text-neutral-200 dark:hover:text-white"
              >
                {foldersExpanded ? (
                  <FiChevronDown size={16} />
                ) : (
                  <FiChevronRight size={16} />
                )}
                <span>Folder yang disarankan</span>
              </button>

              {foldersExpanded && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {filteredFolders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() =>
                        router.push(`/drive?folderId=${encodeURIComponent(folder.id)}`)
                      }
                      className="flex min-h-[58px] items-center gap-3 rounded-xl bg-[#f0f4f9] px-3.5 py-2.5 text-left transition-colors hover:bg-[#e3e9f1] dark:bg-[#1e1f20] dark:hover:bg-[#2a2b2e]"
                    >
                      <FiFolder
                        size={20}
                        className="shrink-0 fill-neutral-500/30 text-neutral-700 dark:fill-neutral-400/20 dark:text-neutral-300"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                          {folder.name}
                        </span>
                        <span className="block truncate text-[11px] text-neutral-600 dark:text-neutral-400">
                          di Drive Saya
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Suggested Files */}
          {!loading && !error && filteredFiles.length > 0 && (
            <section aria-label="File yang disarankan" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFilesExpanded((v) => !v)}
                  className="inline-flex items-center gap-2 text-sm font-medium text-neutral-800 hover:text-neutral-950 dark:text-neutral-200 dark:hover:text-white"
                >
                  {filesExpanded ? (
                    <FiChevronDown size={16} />
                  ) : (
                    <FiChevronRight size={16} />
                  )}
                  <span>File yang disarankan</span>
                </button>

                <div
                  role="group"
                  aria-label="Mode tampilan"
                  className="inline-flex overflow-hidden rounded-full border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-[#1e1f20]"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    aria-label="Tampilan daftar"
                    aria-pressed={viewMode === "list"}
                    className={`inline-flex h-8 items-center gap-1 px-2.5 text-xs font-medium transition-colors ${
                      viewMode === "list"
                        ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                        : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {viewMode === "list" && <FiCheck size={12} />}
                    <FiList size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-label="Tampilan petak"
                    aria-pressed={viewMode === "grid"}
                    className={`inline-flex h-8 items-center gap-1 border-l border-neutral-300 px-2.5 text-xs font-medium transition-colors dark:border-neutral-700 ${
                      viewMode === "grid"
                        ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                        : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {viewMode === "grid" && <FiCheck size={12} />}
                    <FiGrid size={15} />
                  </button>
                </div>
              </div>

              {filesExpanded && (
                <DriveFileList
                  files={filteredFiles}
                  viewMode={viewMode}
                  listVariant="home"
                  selectedFileId={selectedFileId}
                  onSelectFile={(f) => setSelectedFileId(f.id)}
                  onPreview={(f) => setPreviewTarget(f)}
                  onDownload={(id) => void handleDownload(id)}
                  onShare={(f) => setShareTarget(f)}
                  onChannel={(f) => setChannelTarget(f)}
                  onSend={(f) => setSendTarget(f)}
                  onDetail={(f) => {
                    setSelectedFileId(f.id);
                    setShowInspector(true);
                  }}
                  onToggleStar={(f) => void handleToggleStar(f)}
                  onRename={(f) => {
                    setRenameTarget({ id: f.id, name: f.name });
                    setRenameValue(f.name);
                  }}
                  onTrash={(id) => void handleTrashFile(id)}
                  onOpenFolder={(fId) =>
                    router.push(fId ? `/drive?folderId=${encodeURIComponent(fId)}` : "/drive")
                  }
                />
              )}
            </section>
          )}
        </div>

        <DriveInspector
          open={showInspector}
          isCompactViewport={isCompactViewport}
          selectedFile={selectedFile}
          emptySubtitle={`${filteredFolders.length} folder dan ${filteredFiles.length} file disarankan. Pilih file untuk melihat detail.`}
          onClose={() => setShowInspector(false)}
          onPreview={(f) => setPreviewTarget(f)}
          onDownload={(id) => void handleDownload(id)}
          onShare={(f) => setShareTarget(f)}
          onChannel={(f) => setChannelTarget(f)}
          onSend={(f) => setSendTarget(f)}
        />
      </div>

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Ubah Nama"
      >
        <form onSubmit={handleRenameSubmit} className="space-y-4">
          <input
            type="text"
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
          />
          <button
            type="submit"
            disabled={!renameValue.trim()}
            className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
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

export default function HomePageView() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-6 text-sm text-neutral-600 dark:text-neutral-400">
          Memuat Beranda...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
