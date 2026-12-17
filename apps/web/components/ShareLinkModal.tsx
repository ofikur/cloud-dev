"use client";

import { useCallback, useEffect, useState } from "react";
import { FiCheck, FiCopy, FiLink, FiTrash2 } from "react-icons/fi";

import Modal from "./Modal";
import { copyToClipboardWithToast, mutateWithToast } from "@/lib/clientActions";
import { formatDateTime } from "@/lib/format";
import { toast } from "@/lib/toastStore";

interface ShareRow {
  id: string;
  slug: string;
  max_downloads: number | null;
  download_count: number;
  allow_preview: boolean;
  expires_at: string | null;
  is_revoked: boolean;
  hasPassword: boolean;
}

interface ShareLinkModalProps {
  file: { id: string; name: string } | null;
  onClose: () => void;
}

export default function ShareLinkModal({ file, onClose }: ShareLinkModalProps) {
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [password, setPassword] = useState("");
  const [expiresInHours, setExpiresInHours] = useState("24");
  const [maxDownloads, setMaxDownloads] = useState("");
  const [allowPreview, setAllowPreview] = useState(true);
  const [creating, setCreating] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadShares = useCallback(async () => {
    if (!file) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/shares?fileId=${file.id}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok) {
        setShares((json.shares ?? []).filter((s: ShareRow) => !s.is_revoked));
      }
    } finally {
      setLoading(false);
    }
  }, [file]);

  useEffect(() => {
    if (file) {
      setPassword("");
      setMaxDownloads("");
      setError(null);
      void loadShares();
    }
  }, [file, loadShares]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: file.id,
          password: password.trim() || undefined,
          expiresInHours: expiresInHours ? Number(expiresInHours) : null,
          maxDownloads: maxDownloads ? Number(maxDownloads) : null,
          allowPreview,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal membuat link berbagi.");
      }
      setPassword("");
      toast.success("Link berbagi berhasil dibuat.");
      await loadShares();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat link.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const { ok } = await mutateWithToast(
      `/api/shares/${id}`,
      { method: "DELETE" },
      "Link berbagi berhasil dicabut.",
      "Gagal mencabut link berbagi.",
    );
    if (ok) {
      setShares((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleCopy = async (slug: string) => {
    const url = `${window.location.origin}/s/${slug}`;
    const copied = await copyToClipboardWithToast(
      url,
      "Link berbagi disalin ke clipboard.",
    );
    if (copied) {
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 1800);
    }
  };

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title={file ? `Bagikan "${file.name}"` : "Bagikan Link"}
    >
      <div className="space-y-5">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="share-expiry"
                className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Masa Berlaku
              </label>
              <select
                id="share-expiry"
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
              >
                <option value="1">1 jam</option>
                <option value="24">24 jam</option>
                <option value="168">7 hari</option>
                <option value="">Tanpa batas waktu</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="share-max-dl"
                className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
              >
                Batas Download (Opsional)
              </label>
              <input
                id="share-max-dl"
                type="number"
                min={1}
                value={maxDownloads}
                onChange={(e) => setMaxDownloads(e.target.value)}
                placeholder="Mis. 1 untuk sekali pakai"
                className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="share-pass"
              className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Password Link (Opsional)
            </label>
            <input
              id="share-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kosongkan jika tanpa password"
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-neutral-800 dark:text-neutral-200">
            <input
              type="checkbox"
              checked={allowPreview}
              onChange={(e) => setAllowPreview(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Izinkan preview di browser</span>
          </label>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <FiLink size={15} />
            <span>{creating ? "Membuat Link..." : "Buat Share Link Baru"}</span>
          </button>
        </form>

        <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
            Link Aktif
          </h3>
          {loading ? (
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Memuat link aktif...
            </p>
          ) : shares.length === 0 ? (
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Belum ada link berbagi aktif untuk file ini.
            </p>
          ) : (
            <ul className="space-y-2">
              {shares.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 p-2.5 text-xs dark:border-neutral-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono font-medium text-neutral-900 dark:text-neutral-100">
                      /s/{s.slug}
                    </p>
                    <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                      Unduhan: {s.download_count}
                      {s.max_downloads ? `/${s.max_downloads}` : ""} ·{" "}
                      {s.hasPassword ? "Berpassword · " : ""}
                      {s.expires_at ? `Exp ${formatDateTime(s.expires_at)}` : "Tanpa expired"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy(s.slug)}
                      aria-label={`Salin link /s/${s.slug}`}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-neutral-200 px-2.5 font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                    >
                      {copiedSlug === s.slug ? <FiCheck size={14} /> : <FiCopy size={14} />}
                      <span>{copiedSlug === s.slug ? "Disalin" : "Salin"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRevoke(s.id)}
                      aria-label={`Cabut link /s/${s.slug}`}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-neutral-200 text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
