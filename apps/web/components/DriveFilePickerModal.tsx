"use client";

import { useEffect, useState } from "react";
import { FiSearch } from "react-icons/fi";
import { CloudFileItem } from "@ofikur-cloud/shared";

import FileTypeBadge from "./FileTypeBadge";
import Modal from "./Modal";
import { formatBytes } from "@/lib/format";

interface DriveFilePickerModalProps {
  open: boolean;
  onClose: () => void;
  onPick: (file: CloudFileItem) => void;
}

export default function DriveFilePickerModal({
  open,
  onClose,
  onPick,
}: DriveFilePickerModalProps) {
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<CloudFileItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) {
          params.set("q", query.trim());
        }
        const res = await fetch(`/api/files?${params.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (res.ok) {
          setFiles(json.files ?? []);
        }
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [open, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pilih File dari Drive Saya"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <FiSearch
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari file di Drive Saya..."
            className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-neutral-50 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
          />
        </div>

        <div className="max-h-80 divide-y divide-neutral-200 overflow-y-auto rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {loading ? (
            <p className="p-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
              Memuat file Drive...
            </p>
          ) : files.length === 0 ? (
            <p className="p-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
              Tidak ada file ditemukan.
            </p>
          ) : (
            files.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => {
                  onPick(file);
                  onClose();
                }}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-neutral-800/70"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <FileTypeBadge
                    name={file.name}
                    mimeType={file.mime_type}
                    mediaKind={file.media_kind}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {file.name}
                    </span>
                    <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                      {formatBytes(file.size_bytes)}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  Pilih
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
