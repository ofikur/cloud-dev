"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FiCheck, FiHash, FiPlusCircle, FiSend } from "react-icons/fi";
import { CloudChannelItem } from "@ofikur-cloud/shared";

import Modal from "./Modal";
import { toast } from "@/lib/toastStore";

interface SendToChannelModalProps {
  file: { id: string; name: string } | null;
  onClose: () => void;
  onSent?: (channelId: string) => void;
}

export default function SendToChannelModal({
  file,
  onClose,
  onSent,
}: SendToChannelModalProps) {
  const [channels, setChannels] = useState<CloudChannelItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedChannelId, setSelectedChannelId] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentDone, setSentDone] = useState(false);

  useEffect(() => {
    if (!file) return;
    setSentDone(false);
    setError(null);
    setMessage("");
    setSelectedChannelId("");

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/channels", { cache: "no-store" });
        const json = await res.json();
        if (!cancelled && res.ok) {
          const eligible: CloudChannelItem[] = (json.channels ?? []).filter(
            (ch: CloudChannelItem) =>
              ch.allow_member_post ||
              ch.my_role === "owner" ||
              ch.my_role === "admin",
          );
          setChannels(eligible);
          if (eligible.length > 0) {
            setSelectedChannelId(eligible[0].id);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [file]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !selectedChannelId) {
      setError("Pilih channel tujuan terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/channels/${selectedChannelId}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: file.id,
          message: message.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal mengirim file ke channel.");
      }
      setSentDone(true);
      toast.success(`File "${file.name}" berhasil dikirim ke channel.`);
      onSent?.(selectedChannelId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim file ke channel.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title={file ? `Kirim "${file.name}" ke Channel` : "Kirim ke Channel"}
    >
      {sentDone ? (
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <FiCheck size={22} />
          </div>
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
            File berhasil dikirim ke stream channel.
          </p>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Semua anggota yang diundang di channel dapat langsung melihat pratinjau, mengunduh, atau menyimpan salinannya.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {selectedChannelId && (
              <Link
                href={`/channels?channelId=${selectedChannelId}`}
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Buka Channel
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
            >
              Tutup
            </button>
          </div>
        </div>
      ) : loading ? (
        <p className="py-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
          Memuat daftar channel Anda...
        </p>
      ) : channels.length === 0 ? (
        <div className="space-y-4 py-3 text-center">
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
            Anda belum memiliki channel.
          </p>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Buat channel terlebih dahulu dan undang user untuk mengirim file secara publik di alur chat channel.
          </p>
          <Link
            href="/channels?create=1"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
          >
            <FiPlusCircle size={16} />
            <span>Buat Channel Sekarang</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-neutral-200 p-2 dark:border-neutral-800">
            {channels.map((ch) => {
              const selected = selectedChannelId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannelId(ch.id)}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                      : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FiHash size={15} className="shrink-0" />
                    <span className="truncate font-medium">{ch.name}</span>
                  </span>
                  <span className="shrink-0 text-xs text-neutral-600 dark:text-neutral-400">
                    {ch.member_count} anggota
                  </span>
                </button>
              );
            })}
          </div>

          <div>
            <label
              htmlFor="channel-post-note"
              className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Pesan Chat / Keterangan (opsional)
            </label>
            <textarea
              id="channel-post-note"
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mis. Ini aset desain final..."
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
            disabled={submitting || !selectedChannelId}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <FiSend size={16} />
            <span>{submitting ? "Mengirim..." : "Kirim ke Channel"}</span>
          </button>
        </form>
      )}
    </Modal>
  );
}
