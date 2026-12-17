"use client";

import { useEffect, useState } from "react";
import { FiCheck, FiFlag } from "react-icons/fi";
import { ReportCategory } from "@ofikur-cloud/shared";

import Modal from "./Modal";
import { toast } from "@/lib/toastStore";

export interface ReportTarget {
  targetType: "channel_post" | "transfer" | "share_link";
  targetId?: string;
  shareSlug?: string;
  channelId?: string;
  label: string;
}

interface ReportContentModalProps {
  target: ReportTarget | null;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: ReportCategory; label: string }> = [
  { id: "nsfw", label: "Konten Dewasa / Sensitif (NSFW)" },
  { id: "privacy", label: "Data Pribadi / Rahasia Tanpa Izin" },
  { id: "malware", label: "Malware / File Berbahaya / Phishing" },
  { id: "violence", label: "Kekerasan / Ancaman / Ilegal" },
  { id: "copyright", label: "Pelanggaran Hak Cipta" },
  { id: "other", label: "Pelanggaran Lainnya" },
];

export default function ReportContentModal({
  target,
  onClose,
}: ReportContentModalProps) {
  const [category, setCategory] = useState<ReportCategory>("nsfw");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!target) return;
    setCategory("nsfw");
    setDetails("");
    setError(null);
    setDone(false);
  }, [target]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: target.targetType,
          targetId: target.targetId,
          shareSlug: target.shareSlug,
          channelId: target.channelId,
          category,
          details: details.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal mengirim laporan.");
      }
      setDone(true);
      toast.success("Laporan konten berhasil dikirim ke admin.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim laporan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title="Laporkan Konten Sensitif"
    >
      {done ? (
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <FiCheck size={22} />
          </div>
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
            Laporan berhasil dikirim ke admin CloudODev.
          </p>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Admin akan meninjau konten tersebut, menghapus jika melanggar ketentuan, dan menindak akun pengirim bila diperlukan.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-full bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700"
          >
            Tutup
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Target: <strong className="text-neutral-900 dark:text-neutral-100">{target?.label}</strong>
          </p>

          <div>
            <label htmlFor="rep-category" className="mb-1.5 block text-sm font-medium">
              Kategori Pelanggaran
            </label>
            <select
              id="rep-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-details" className="mb-1.5 block text-sm font-medium">
              Keterangan Tambahan (opsional)
            </label>
            <textarea
              id="rep-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Jelaskan secara singkat alasan konten ini perlu ditinjau..."
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            <FiFlag size={15} />
            <span>{submitting ? "Mengirim Laporan..." : "Kirim Laporan ke Admin"}</span>
          </button>
        </form>
      )}
    </Modal>
  );
}
