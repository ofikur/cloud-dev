"use client";

import { useEffect, useState } from "react";
import {
  FiDownload,
  FiEdit2,
  FiEye,
  FiFolder,
  FiHardDrive,
  FiHash,
  FiInfo,
  FiLink,
  FiMoreVertical,
  FiSend,
  FiStar,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import { CloudFileItem } from "@ofikur-cloud/shared";

import FileTypeBadge from "./FileTypeBadge";
import Modal from "./Modal";
import { formatBytes, formatDateTime } from "@/lib/format";

export interface DriveFileRow extends CloudFileItem {
  thumbnail_url?: string | null;
  folder_name?: string | null;
}

export function getRecentBucketLabel(isoDate: string): string {
  const target = new Date(isoDate);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
  );
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfTarget.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays <= 0) return "Hari ini";
  if (diffDays === 1) return "Kemarin";
  if (diffDays <= 6) return "Awal minggu ini";
  if (diffDays <= 13) return "Minggu lalu";
  if (
    target.getMonth() === now.getMonth() &&
    target.getFullYear() === now.getFullYear()
  ) {
    return "Bulan ini";
  }
  return "Lebih lama";
}

function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

function getSuggestedReason(file: DriveFileRow): string {
  const createdMs = new Date(file.created_at).getTime();
  const updatedMs = new Date(file.updated_at || file.created_at).getTime();
  const label = updatedMs - createdMs > 5000 ? "Anda mengubahnya" : "Anda mengunggahnya";
  return `${label} · ${formatShortDate(file.updated_at || file.created_at)}`;
}

interface DriveFileListProps {
  files: DriveFileRow[];
  viewMode: "list" | "grid";
  listVariant?: "drive" | "home" | "recent";
  selectedFileId?: string | null;
  onSelectFile?: (file: DriveFileRow) => void;
  onPreview: (file: DriveFileRow) => void;
  onDownload: (fileId: string) => void;
  onShare: (file: { id: string; name: string }) => void;
  onChannel: (file: { id: string; name: string }) => void;
  onSend: (file: { id: string; name: string }) => void;
  onDetail: (file: DriveFileRow) => void;
  onToggleStar: (file: DriveFileRow) => void;
  onRename: (file: DriveFileRow) => void;
  onTrash: (fileId: string) => void;
  onOpenFolder?: (folderId: string | null) => void;
}

export default function DriveFileList({
  files,
  viewMode,
  listVariant = "drive",
  selectedFileId = null,
  onSelectFile,
  onPreview,
  onDownload,
  onShare,
  onChannel,
  onSend,
  onDetail,
  onToggleStar,
  onRename,
  onTrash,
  onOpenFolder,
}: DriveFileListProps) {
  const [openMenuFileId, setOpenMenuFileId] = useState<string | null>(null);
  const [mobileActionFile, setMobileActionFile] = useState<DriveFileRow | null>(null);

  useEffect(() => {
    if (!openMenuFileId) return;
    const closeMenu = () => setOpenMenuFileId(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [openMenuFileId]);

  const openFileActionsMenu = (file: DriveFileRow) => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMobileActionFile(file);
    } else {
      setOpenMenuFileId((prev) => (prev === file.id ? null : file.id));
    }
  };

  const renderDesktopMenu = (file: DriveFileRow) => (
    <div className="absolute right-0 top-10 z-40 w-56 rounded-xl border border-neutral-200 bg-white py-1.5 text-left shadow-xl dark:border-neutral-700 dark:bg-[#28292c]">
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onPreview(file);
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <FiEye size={14} />
        <span>Pratinjau</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onDetail(file);
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <FiInfo size={14} />
        <span>Detail Item</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onChannel({ id: file.id, name: file.name });
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <FiHash size={14} />
        <span>Kirim ke Channel Publik</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onSend({ id: file.id, name: file.name });
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <FiSend size={14} />
        <span>Kirim ke User Langsung</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onToggleStar(file);
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <FiStar size={14} />
        <span>{file.is_starred ? "Hapus bintang" : "Tambahkan bintang"}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onRename(file);
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-700"
      >
        <FiEdit2 size={14} />
        <span>Ubah nama</span>
      </button>
      <div className="my-1 border-t border-neutral-200 dark:border-neutral-700" />
      <button
        type="button"
        onClick={() => {
          setOpenMenuFileId(null);
          onTrash(file.id);
        }}
        className="flex min-h-[38px] w-full items-center gap-2.5 px-3.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
      >
        <FiTrash2 size={14} />
        <span>Pindahkan ke sampah</span>
      </button>
    </div>
  );

  const renderGridCards = (rows: DriveFileRow[]) => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {rows.map((file) => {
        const isSelected = selectedFileId === file.id;
        return (
          <div
            key={file.id}
            onClick={() => onSelectFile?.(file)}
            className={`relative flex cursor-pointer flex-col overflow-hidden rounded-xl border transition-colors ${
              isSelected
                ? "border-blue-500 bg-[#e8f0fe] dark:border-blue-400 dark:bg-[#004a77]/35"
                : "border-neutral-200 bg-[#f0f4f9] hover:bg-[#e3e9f1] dark:border-neutral-800 dark:bg-[#1e1f20] dark:hover:bg-[#2a2b2e]"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <FileTypeBadge
                  name={file.name}
                  mimeType={file.mime_type}
                  mediaKind={file.media_kind}
                />
                <span className="truncate text-xs font-medium text-neutral-900 dark:text-neutral-100">
                  {file.name}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openFileActionsMenu(file);
                }}
                aria-label={`Menu aksi untuk ${file.name}`}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
              >
                <FiMoreVertical size={14} />
              </button>
            </div>

            {openMenuFileId === file.id && (
              <div onClick={(e) => e.stopPropagation()} className="relative z-40">
                {renderDesktopMenu(file)}
              </div>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreview(file);
              }}
              className="mx-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-white dark:bg-[#131314]"
            >
              {file.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={file.thumbnail_url}
                  alt={file.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <FileTypeBadge
                  name={file.name}
                  mimeType={file.mime_type}
                  mediaKind={file.media_kind}
                  size="lg"
                />
              )}
            </button>

            <div
              className="flex items-center justify-between gap-1 px-2.5 py-2"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">
                {formatBytes(file.size_bytes)}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onShare({ id: file.id, name: file.name })}
                  title="Bagikan Link"
                  aria-label={`Bagikan link ${file.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <FiLink size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(file.id)}
                  title="Download"
                  aria-label={`Download ${file.name}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <FiDownload size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onChannel({ id: file.id, name: file.name })}
                  title="Kirim ke Channel"
                  aria-label={`Kirim ${file.name} ke channel`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-blue-700 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-950/60"
                >
                  <FiHash size={14} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderListRows = (rows: DriveFileRow[], showHeader: boolean) => (
    <div
      className={
        listVariant === "recent"
          ? "divide-y divide-neutral-200/70 dark:divide-neutral-800/70"
          : "rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#131314]"
      }
    >
      {showHeader && listVariant === "drive" && (
        <div className="hidden border-b border-neutral-200 px-4 py-2.5 text-xs font-semibold text-neutral-600 dark:border-neutral-800 dark:text-neutral-400 md:grid md:grid-cols-[minmax(0,1fr)_84px_148px_88px_156px] md:items-center md:gap-3">
          <span>Nama</span>
          <span>Pemilik</span>
          <span>Terakhir diubah</span>
          <span>Ukuran</span>
          <span className="text-right">Aksi</span>
        </div>
      )}

      {showHeader && listVariant === "home" && (
        <div className="hidden border-b border-neutral-200 px-4 py-2.5 text-xs font-semibold text-neutral-600 dark:border-neutral-800 dark:text-neutral-400 md:grid md:grid-cols-[minmax(0,1fr)_220px_150px_156px] md:items-center md:gap-3">
          <span>Nama</span>
          <span>Alasan file disarankan</span>
          <span>Lokasi</span>
          <span className="text-right">Aksi</span>
        </div>
      )}

      <div className="divide-y divide-neutral-200/80 dark:divide-neutral-800/80">
        {rows.map((file) => {
          const isSelected = selectedFileId === file.id;
          const menuOpen = openMenuFileId === file.id;
          const gridClass =
            listVariant === "home"
              ? "md:grid-cols-[minmax(0,1fr)_220px_150px_156px]"
              : listVariant === "recent"
                ? "md:grid-cols-[minmax(0,1fr)_180px_96px_156px]"
                : "md:grid-cols-[minmax(0,1fr)_84px_148px_88px_156px]";

          return (
            <div
              key={file.id}
              onClick={() => onSelectFile?.(file)}
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 transition-colors md:gap-3 md:px-4 ${gridClass} ${
                isSelected
                  ? "bg-[#e8f0fe] dark:bg-[#004a77]/35"
                  : "hover:bg-[#f0f4f9]/75 dark:hover:bg-[#1e1f20]"
              }`}
            >
              {/* Column 1: Icon/Thumb + Truncated Name */}
              <div className="flex min-w-0 items-center gap-2.5">
                {file.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={file.thumbnail_url}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-700"
                  />
                ) : (
                  <FileTypeBadge
                    name={file.name}
                    mimeType={file.mime_type}
                    mediaKind={file.media_kind}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreview(file);
                    }}
                    className="block w-full truncate text-left text-sm font-medium text-neutral-900 hover:text-blue-700 focus-visible:outline-none focus-visible:underline dark:text-neutral-100 dark:hover:text-blue-400"
                  >
                    {file.name}
                  </button>
                  <p className="mt-0.5 truncate text-[11px] text-neutral-500 md:hidden">
                    {listVariant === "drive"
                      ? `${formatBytes(file.size_bytes)} · ${formatDateTime(file.created_at)}`
                      : getSuggestedReason(file)}
                  </p>
                </div>
                {file.is_starred && (
                  <FiStar
                    size={14}
                    className="shrink-0 fill-amber-400 text-amber-500"
                    aria-label="Berbintang"
                  />
                )}
              </div>

              {/* Variant Columns */}
              {listVariant === "home" ? (
                <>
                  <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                    {getSuggestedReason(file)}
                  </span>
                  <div className="hidden min-w-0 md:block">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFolder?.(file.folder_id ?? null);
                      }}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-1 text-xs text-neutral-700 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-700"
                    >
                      {file.folder_id ? (
                        <FiFolder size={13} className="shrink-0" />
                      ) : (
                        <FiHardDrive size={13} className="shrink-0" />
                      )}
                      <span className="truncate">
                        {file.folder_name || "Drive Saya"}
                      </span>
                    </button>
                  </div>
                </>
              ) : listVariant === "recent" ? (
                <>
                  <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                    {getSuggestedReason(file)}
                  </span>
                  <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                    {formatBytes(file.size_bytes)}
                  </span>
                </>
              ) : (
                <>
                  <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                    Saya
                  </span>
                  <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                    {formatDateTime(file.updated_at || file.created_at)}
                  </span>
                  <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                    {formatBytes(file.size_bytes)}
                  </span>
                </>
              )}

              {/* Actions */}
              <div
                className="relative flex shrink-0 items-center justify-end gap-0.5"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onShare({ id: file.id, name: file.name })}
                  title="Bagikan Link Publik"
                  aria-label={`Bagikan link ${file.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200/80 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <FiLink size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(file.id)}
                  title="Download Asli"
                  aria-label={`Download ${file.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200/80 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <FiDownload size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => onChannel({ id: file.id, name: file.name })}
                  title="Kirim ke Channel Publik"
                  aria-label={`Kirim ${file.name} ke channel`}
                  className="hidden h-9 w-9 items-center justify-center rounded-full text-blue-700 hover:bg-blue-100/80 sm:inline-flex dark:text-blue-400 dark:hover:bg-blue-950/60"
                >
                  <FiHash size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => openFileActionsMenu(file)}
                  aria-label={`Menu aksi untuk ${file.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-200/80 dark:text-neutral-300 dark:hover:bg-neutral-700"
                >
                  <FiMoreVertical size={15} />
                </button>

                {menuOpen && renderDesktopMenu(file)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // Recent variant groups files chronologically like Google Drive Terbaru
  const groupedRecent =
    listVariant === "recent"
      ? Array.from(
          files.reduce((map, f) => {
            const label = getRecentBucketLabel(f.updated_at || f.created_at);
            const bucket = map.get(label) ?? [];
            bucket.push(f);
            map.set(label, bucket);
            return map;
          }, new Map<string, DriveFileRow[]>()),
        )
      : null;

  return (
    <>
      {groupedRecent ? (
        <div className="space-y-6">
          {groupedRecent.map(([bucketLabel, groupRows]) => (
            <section key={bucketLabel} className="space-y-2.5">
              <h2 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {bucketLabel}
              </h2>
              {viewMode === "list"
                ? renderListRows(groupRows, false)
                : renderGridCards(groupRows)}
            </section>
          ))}
        </div>
      ) : viewMode === "list" ? (
        renderListRows(files, true)
      ) : (
        renderGridCards(files)
      )}

      {/* Mobile Bottom Sheet Action Menu */}
      <Modal
        open={Boolean(mobileActionFile)}
        onClose={() => setMobileActionFile(null)}
        title={mobileActionFile?.name ?? "Aksi File"}
      >
        {mobileActionFile && (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onPreview(target);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiEye size={17} />
              <span>Pratinjau File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onDownload(target.id);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiDownload size={17} />
              <span>Download Asli</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onShare({ id: target.id, name: target.name });
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
            >
              <FiLink size={17} />
              <span>Bagikan Link Publik</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onChannel({ id: target.id, name: target.name });
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiHash size={17} />
              <span>Kirim ke Channel Publik</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onSend({ id: target.id, name: target.name });
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiSend size={17} />
              <span>Kirim ke User Langsung</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onDetail(target);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiInfo size={17} />
              <span>Detail File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onToggleStar(target);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiStar size={17} />
              <span>
                {mobileActionFile.is_starred
                  ? "Hapus Bintang"
                  : "Tambah ke Berbintang"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onRename(target);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FiEdit2 size={17} />
              <span>Ubah Nama</span>
            </button>
            <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
            <button
              type="button"
              onClick={() => {
                const target = mobileActionFile;
                setMobileActionFile(null);
                onTrash(target.id);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <FiTrash2 size={17} />
              <span>Pindahkan ke Sampah</span>
            </button>
          </div>
        )}
      </Modal>
    </>
  );
}

interface DriveInspectorProps {
  open: boolean;
  isCompactViewport: boolean;
  selectedFile: DriveFileRow | null;
  emptySubtitle: string;
  onClose: () => void;
  onPreview: (file: DriveFileRow) => void;
  onDownload: (fileId: string) => void;
  onShare: (file: { id: string; name: string }) => void;
  onChannel: (file: { id: string; name: string }) => void;
  onSend: (file: { id: string; name: string }) => void;
}

export function DriveInspector({
  open,
  isCompactViewport,
  selectedFile,
  emptySubtitle,
  onClose,
  onPreview,
  onDownload,
  onShare,
  onChannel,
  onSend,
}: DriveInspectorProps) {
  if (!open) return null;

  const content = !selectedFile ? (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <FiInfo size={28} className="mb-2 text-neutral-400" />
      <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
        Ringkasan Detail
      </p>
      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
        {emptySubtitle}
      </p>
    </div>
  ) : (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900">
        {selectedFile.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={selectedFile.thumbnail_url}
            alt={selectedFile.name}
            className="h-44 w-full object-cover"
          />
        ) : (
          <div className="flex h-36 items-center justify-center">
            <FileTypeBadge
              name={selectedFile.name}
              mimeType={selectedFile.mime_type}
              mediaKind={selectedFile.media_kind}
              size="lg"
            />
          </div>
        )}
      </div>

      <div>
        <p className="break-all text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          {selectedFile.name}
        </p>
        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
          {selectedFile.mime_type}
        </p>
      </div>

      <dl className="space-y-2 border-t border-neutral-200 pt-3 text-xs dark:border-neutral-800">
        <div className="flex justify-between gap-2">
          <dt className="text-neutral-500">Ukuran</dt>
          <dd className="font-medium text-neutral-900 dark:text-neutral-100">
            {formatBytes(selectedFile.size_bytes)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-neutral-500">Lokasi</dt>
          <dd className="font-medium text-neutral-900 dark:text-neutral-100">
            {selectedFile.folder_name || "Drive Saya"}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-neutral-500">Diubah</dt>
          <dd className="font-medium text-neutral-900 dark:text-neutral-100">
            {formatDateTime(selectedFile.updated_at || selectedFile.created_at)}
          </dd>
        </div>
      </dl>

      <div className="grid grid-cols-1 gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => onPreview(selectedFile)}
          className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700"
        >
          <FiEye size={14} />
          <span>Pratinjau</span>
        </button>
        <button
          type="button"
          onClick={() => onDownload(selectedFile.id)}
          className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          <FiDownload size={14} />
          <span>Download Asli</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onShare({ id: selectedFile.id, name: selectedFile.name })
          }
          className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          <FiLink size={14} />
          <span>Bagikan Link Publik</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onChannel({ id: selectedFile.id, name: selectedFile.name })
          }
          className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300"
        >
          <FiHash size={14} />
          <span>Kirim ke Channel Publik</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onSend({ id: selectedFile.id, name: selectedFile.name })
          }
          className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
        >
          <FiSend size={14} />
          <span>Kirim ke User Langsung</span>
        </button>
      </div>
    </div>
  );

  if (isCompactViewport) {
    return (
      <Modal open={open} onClose={onClose} title="Detail Item">
        {content}
      </Modal>
    );
  }

  return (
    <aside className="hidden w-80 shrink-0 flex-col border-l border-neutral-200 pl-5 xl:flex dark:border-neutral-800">
      <div className="mb-4 flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
        <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          Detail Item
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel detail"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
        >
          <FiX size={16} />
        </button>
      </div>
      {content}
    </aside>
  );
}
