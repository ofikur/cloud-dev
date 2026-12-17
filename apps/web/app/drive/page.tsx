"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiCheck,
  FiChevronRight,
  FiEdit2,
  FiFolder,
  FiFolderPlus,
  FiGrid,
  FiHardDrive,
  FiInfo,
  FiList,
  FiStar,
  FiTrash2,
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

interface CachedDriveState {
  folders: FolderItem[];
  breadcrumbs: Array<{ id: string; name: string }>;
  files: DriveFileRow[];
}

type SortKey = "newest" | "name" | "size";
type TypeFilter = "all" | "photo" | "document" | "video" | "audio";

function DriveContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialFolderId = searchParams.get("folderId")?.trim() || null;
  const openNewFolderParam = searchParams.get("newFolder") === "1";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { enqueueFiles, revision } = useUploadStore();

  const [folderId, setFolderId] = useState<string | null>(initialFolderId);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [starredOnly, setStarredOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [showInspector, setShowInspector] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  const cacheKey = `drive:${folderId ?? "root"}:${starredOnly}:${typeFilter}:${searchQuery.trim()}`;
  const initialCache = getCachedData<CachedDriveState>(cacheKey);

  const [folders, setFolders] = useState<FolderItem[]>(initialCache?.folders ?? []);
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>(
    initialCache?.breadcrumbs ?? [],
  );
  const [files, setFiles] = useState<DriveFileRow[]>(initialCache?.files ?? []);
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState<string | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);

  const [newFolderOpen, setNewFolderOpen] = useState(openNewFolderParam);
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
  const [channelTarget, setChannelTarget] = useState<{ id: string; name: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const update = () => setIsCompactViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (openNewFolderParam) {
      setNewFolderOpen(true);
      router.replace("/drive");
    }
  }, [openNewFolderParam, router]);

  useEffect(() => {
    const qParam = searchParams.get("q");
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
    const fParam = searchParams.get("folderId");
    if (fParam !== null) {
      setFolderId(fParam.trim() || null);
    }
  }, [searchParams]);

  const loadDrive = useCallback(async () => {
    const existingCache = getCachedData<CachedDriveState>(cacheKey);
    if (existingCache) {
      setFolders(existingCache.folders);
      setBreadcrumbs(existingCache.breadcrumbs);
      setFiles(existingCache.files);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const folderUrl = folderId
        ? `/api/folders?parentId=${encodeURIComponent(folderId)}`
        : "/api/folders";

      const fileParams = new URLSearchParams();
      if (starredOnly) fileParams.set("starred", "true");
      else if (searchQuery.trim()) fileParams.set("q", searchQuery.trim());
      else if (typeFilter !== "all") fileParams.set("mediaKind", typeFilter);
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

      const nextState: CachedDriveState = {
        folders: folderJson.folders ?? [],
        breadcrumbs: folderJson.breadcrumbs ?? [],
        files: fileJson.files ?? [],
      };
      setCachedData(cacheKey, nextState);
      setFolders(nextState.folders);
      setBreadcrumbs(nextState.breadcrumbs);
      setFiles(nextState.files);
    } catch (err) {
      if (!existingCache) {
        setError(err instanceof Error ? err.message : "Gagal memuat Drive.");
      }
    } finally {
      setLoading(false);
    }
  }, [cacheKey, folderId, searchQuery, starredOnly, typeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDrive();
    }, searchQuery ? 180 : 0);
    return () => clearTimeout(timer);
  }, [loadDrive, revision, searchQuery]);

  const displayedFiles = useMemo(() => {
    const filtered = files.filter((f) => {
      if (typeFilter !== "all" && f.media_kind !== typeFilter) return false;
      if (starredOnly && !f.is_starred) return false;
      if (searchQuery.trim()) {
        return f.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === "name") {
      sorted.sort((a, b) => a.name.localeCompare(b.name, "id"));
    } else if (sortBy === "size") {
      sorted.sort((a, b) => Number(b.size_bytes) - Number(a.size_bytes));
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
    }
    return sorted;
  }, [files, searchQuery, sortBy, starredOnly, typeFilter]);

  const selectedFile = useMemo(
    () => displayedFiles.find((f) => f.id === selectedFileId) ?? null,
    [displayedFiles, selectedFileId],
  );

  const handleToggleInspector = () => {
    setShowInspector((prev) => {
      const next = !prev;
      if (next && !selectedFileId && displayedFiles.length > 0) {
        setSelectedFileId(displayedFiles[0].id);
      }
      return next;
    });
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const folderName = newFolderName.trim();
    if (!folderName) return;
    setCreatingFolder(true);
    try {
      const { ok } = await mutateWithToast(
        "/api/folders",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: folderName, parentId: folderId }),
        },
        `Folder "${folderName}" berhasil dibuat.`,
        "Gagal membuat folder.",
      );
      if (ok) {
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
    const nextName = renameValue.trim();
    if (!renameTarget || !nextName) return;
    const url =
      renameTarget.kind === "folder"
        ? `/api/folders/${renameTarget.id}`
        : `/api/files/${renameTarget.id}`;

    const { ok } = await mutateWithToast(
      url,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      },
      `${renameTarget.kind === "folder" ? "Folder" : "File"} diubah nama menjadi "${nextName}".`,
      "Gagal mengubah nama.",
    );
    if (ok) {
      setRenameTarget(null);
      await loadDrive();
    }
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

  const handleTrashItem = async (kind: "file" | "folder", id: string) => {
    const targetName =
      kind === "folder"
        ? folders.find((f) => f.id === id)?.name
        : files.find((f) => f.id === id)?.name;
    const url = kind === "folder" ? `/api/folders/${id}` : `/api/files/${id}`;
    const label = targetName ? `"${targetName}"` : kind === "folder" ? "Folder" : "File";
    const { ok } = await mutateWithToast(
      url,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isTrashed: true }),
      },
      `${kind === "folder" ? "Folder" : "File"} ${targetName ? `${label} ` : ""}dipindahkan ke Sampah.`,
      `Gagal menghapus ${kind === "folder" ? "folder" : "file"}.`,
    );
    if (ok) {
      if (selectedFileId === id) setSelectedFileId(null);
      await loadDrive();
    }
  };

  const handleDirectDownload = async (fileId: string) => {
    const name = files.find((f) => f.id === fileId)?.name;
    await downloadFromTokenEndpoint(
      `/api/files/${fileId}/download-token`,
      name ? `Mengunduh "${name}"...` : "Mengunduh file...",
    );
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingOver(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length > 0) {
      enqueueFiles(dropped, folderId);
    }
  };

  const showingFiltered = Boolean(
    searchQuery.trim() || starredOnly || typeFilter !== "all",
  );

  const filterChips: Array<{ id: TypeFilter; label: string }> = [
    { id: "all", label: "Semua Jenis" },
    { id: "photo", label: "Foto" },
    { id: "document", label: "Dokumen" },
    { id: "video", label: "Video" },
    { id: "audio", label: "Audio" },
  ];

  return (
    <AppShell
      activeFolderId={folderId}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Telusuri file atau folder di Drive"
      onNewFolder={() => setNewFolderOpen(true)}
    >
      <div
        className="relative flex min-h-full gap-5"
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
            <div className="rounded-2xl border-2 border-dashed border-blue-600 bg-white px-8 py-6 text-center shadow-xl dark:bg-[#28292c]">
              <p className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Lepaskan file untuk langsung mengunggah
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                File dienkripsi otomatis sebelum disimpan ke Telegram
              </p>
            </div>
          </div>
        )}

        {/* Main Drive Canvas */}
        <div className="min-w-0 flex-1 space-y-4">
          {/* Drive Top Row — Strict Kanan-Kiri Alignment */}
          <div className="flex items-center justify-between gap-2">
            <nav
              aria-label="Breadcrumb Drive"
              className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
            >
              <button
                type="button"
                onClick={() => {
                  setStarredOnly(false);
                  setTypeFilter("all");
                  setSearchQuery("");
                  setFolderId(null);
                }}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-2 text-base font-medium tracking-tight text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-100 dark:hover:bg-neutral-800 sm:px-3 sm:text-lg"
              >
                <FiHardDrive size={17} className="shrink-0 text-blue-600 dark:text-blue-400" />
                <span className="truncate">Drive Saya</span>
              </button>
              {breadcrumbs.map((crumb) => (
                <span key={crumb.id} className="inline-flex shrink-0 items-center gap-0.5">
                  <FiChevronRight size={15} className="text-neutral-500" />
                  <button
                    type="button"
                    onClick={() => {
                      setStarredOnly(false);
                      setTypeFilter("all");
                      setSearchQuery("");
                      setFolderId(crumb.id);
                    }}
                    className="min-h-[38px] max-w-[140px] truncate rounded-full px-2.5 text-sm font-medium text-neutral-900 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-neutral-100 dark:hover:bg-neutral-800 sm:text-base"
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                aria-label="Buat Folder Baru"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-200 dark:hover:bg-neutral-800 sm:px-3.5 sm:text-sm"
              >
                <FiFolderPlus size={15} />
                <span className="hidden sm:inline">Folder Baru</span>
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
                  className={`inline-flex h-9 items-center gap-1 px-2.5 text-xs font-medium transition-colors ${
                    viewMode === "list"
                      ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                      : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  }`}
                >
                  {viewMode === "list" && <FiCheck size={12} className="hidden sm:inline" />}
                  <FiList size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-label="Tampilan petak"
                  aria-pressed={viewMode === "grid"}
                  className={`inline-flex h-9 items-center gap-1 border-l border-neutral-300 px-2.5 text-xs font-medium transition-colors dark:border-neutral-700 ${
                    viewMode === "grid"
                      ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                      : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  }`}
                >
                  {viewMode === "grid" && <FiCheck size={12} className="hidden sm:inline" />}
                  <FiGrid size={15} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleToggleInspector}
                aria-label="Tampilkan detail item"
                aria-pressed={showInspector}
                title="Detail file"
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  showInspector
                    ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                    : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                }`}
              >
                <FiInfo size={17} />
              </button>
            </div>
          </div>

          {/* Filter Chips Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {filterChips.map((chip) => {
                const active = typeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setTypeFilter(chip.id)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                      active
                        ? "border-blue-300 bg-[#c2e7ff] text-[#001d35] dark:border-blue-700 dark:bg-[#004a77] dark:text-[#c2e7ff]"
                        : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-300 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {active && <FiCheck size={12} />}
                    <span>{chip.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setStarredOnly((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                  starredOnly
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-300 dark:hover:bg-neutral-800"
                }`}
              >
                <FiStar size={13} />
                <span>Berbintang</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="drive-sort" className="text-xs text-neutral-600 dark:text-neutral-400">
                Urutkan:
              </label>
              <select
                id="drive-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="min-h-[34px] rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-200"
              >
                <option value="newest">Terbaru diubah</option>
                <option value="name">Nama (A-Z)</option>
                <option value="size">Ukuran terbesar</option>
              </select>
            </div>
          </div>

          {loading && (
            <div className="rounded-xl border border-neutral-200 bg-[#f8fafd] p-10 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#1b1b1d] dark:text-neutral-400">
              Memuat isi Drive Saya...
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
                className="mt-3 min-h-[44px] rounded-full border border-red-300 bg-white px-5 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-[#1e1f20] dark:text-red-300"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {!loading &&
            !error &&
            (showingFiltered
              ? displayedFiles.length === 0
              : folders.length === 0 && displayedFiles.length === 0) && (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-[#f8fafd] px-6 py-12 text-center dark:border-neutral-700 dark:bg-[#1b1b1d]">
                <p className="text-base font-medium text-neutral-900 dark:text-neutral-100">
                  {showingFiltered
                    ? "Tidak ada file yang cocok dengan filter ini."
                    : "Folder ini masih kosong"}
                </p>
                <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400">
                  {showingFiltered
                    ? "Coba ubah kata kunci pencarian atau pilih Semua Jenis."
                    : "Seret dan lepas file ke halaman ini, atau klik tombol Upload."}
                </p>
                {!showingFiltered && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <FiUpload size={16} />
                      <span>Upload File Pertama</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewFolderOpen(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-neutral-300 bg-white px-5 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#28292c] dark:hover:bg-neutral-800"
                    >
                      <FiFolderPlus size={16} />
                      <span>Buat Folder</span>
                    </button>
                  </div>
                )}
              </div>
            )}

          {/* Folders Section */}
          {!loading && !error && !showingFiltered && folders.length > 0 && (
            <section aria-label="Daftar folder" className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                Folder ({folders.length})
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="group flex items-center justify-between gap-1.5 rounded-xl bg-[#f0f4f9] px-3 py-2 transition-colors hover:bg-[#e3e9f1] dark:bg-[#1e1f20] dark:hover:bg-[#2a2b2e]"
                  >
                    <button
                      type="button"
                      onClick={() => setFolderId(folder.id)}
                      className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
                    >
                      <FiFolder
                        size={18}
                        className="shrink-0 fill-neutral-500/30 text-neutral-700 dark:fill-neutral-400/20 dark:text-neutral-300"
                      />
                      <span className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                        {folder.name}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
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
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200/80 dark:text-neutral-400 dark:hover:bg-neutral-700"
                      >
                        <FiEdit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTrashItem("folder", folder.id)}
                        aria-label={`Pindahkan folder ${folder.name} ke sampah`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-red-700 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-950/60"
                      >
                        <FiTrash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Files Section */}
          {!loading && !error && displayedFiles.length > 0 && (
            <section aria-label="Daftar file" className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                File ({displayedFiles.length})
              </h2>
              <DriveFileList
                files={displayedFiles}
                viewMode={viewMode}
                listVariant="drive"
                selectedFileId={selectedFileId}
                onSelectFile={(f) => setSelectedFileId(f.id)}
                onPreview={(f) => setPreviewTarget(f)}
                onDownload={(id) => void handleDirectDownload(id)}
                onShare={(f) => setShareTarget(f)}
                onChannel={(f) => setChannelTarget(f)}
                onSend={(f) => setSendTarget(f)}
                onDetail={(f) => {
                  setSelectedFileId(f.id);
                  setShowInspector(true);
                }}
                onToggleStar={(f) => void handleToggleStar(f)}
                onRename={(f) => {
                  setRenameTarget({ kind: "file", id: f.id, name: f.name });
                  setRenameValue(f.name);
                }}
                onTrash={(id) => void handleTrashItem("file", id)}
              />
            </section>
          )}
        </div>

        <DriveInspector
          open={showInspector}
          isCompactViewport={isCompactViewport}
          selectedFile={selectedFile}
          emptySubtitle={`${folders.length} folder, ${displayedFiles.length} file. Pilih file untuk melihat detail lengkapnya.`}
          onClose={() => setShowInspector(false)}
          onPreview={(f) => setPreviewTarget(f)}
          onDownload={(id) => void handleDirectDownload(id)}
          onShare={(f) => setShareTarget(f)}
          onChannel={(f) => setChannelTarget(f)}
          onSend={(f) => setSendTarget(f)}
        />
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

export default function DrivePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-6 text-sm text-neutral-600 dark:text-neutral-400">
          Memuat Drive...
        </div>
      }
    >
      <DriveContent />
    </Suspense>
  );
}
