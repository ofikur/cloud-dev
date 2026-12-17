"use client";

import { useEffect, useState } from "react";
import { FiCheck, FiSend } from "react-icons/fi";

import Modal from "./Modal";
import { toast } from "@/lib/toastStore";

interface LookupUser {
  id: string;
  email: string;
  name: string | null;
}

interface SendTransferModalProps {
  file: { id: string; name: string } | null;
  onClose: () => void;
  onSent?: () => void;
}

export default function SendTransferModal({
  file,
  onClose,
  onSent,
}: SendTransferModalProps) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<LookupUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [note, setNote] = useState("");
  const [expiresInHours, setExpiresInHours] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentDone, setSentDone] = useState(false);

  useEffect(() => {
    if (!file) return;
    setSentDone(false);
    setError(null);
    setSelectedUserId("");
    setNote("");
    setQuery("");
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      try {
        const res = await fetch(
          `/api/users/lookup?q=${encodeURIComponent(query.trim())}`,
        );
        const json = await res.json();
        if (res.ok) {
          setUsers(json.users ?? []);
        }
      } finally {
        setLoadingUsers(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [file, query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !selectedUserId) {
      setError("Pilih penerima terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: file.id,
          recipientId: selectedUserId,
          note: note.trim() || undefined,
          expiresInHours: expiresInHours ? Number(expiresInHours) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal mengirim file.");
      }
      setSentDone(true);
      toast.success(`File "${file.name}" berhasil dikirim ke user.`);
      onSent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim file.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title={file ? `Kirim "${file.name}" ke User` : "Kirim File"}
    >
      {sentDone ? (
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
            <FiCheck size={20} />
          </div>
          <p className="text-sm text-neutral-800 dark:text-neutral-200">
            File berhasil dikirim ke inbox penerima tanpa perlu upload ulang.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Selesai
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="recipient-search"
              className="mb-1.5 block text-sm font-medium"
            >
              Cari Penerima (Nama atau Email)
            </label>
            <input
              id="recipient-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama atau email anggota..."
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>

          <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-neutral-200 p-2 dark:border-neutral-800">
            {loadingUsers ? (
              <p className="p-2 text-xs text-neutral-600 dark:text-neutral-400">
                Memuat daftar user...
              </p>
            ) : users.length === 0 ? (
              <p className="p-2 text-xs text-neutral-600 dark:text-neutral-400">
                Belum ada anggota lain yang cocok.
              </p>
            ) : (
              users.map((u) => {
                const selected = selectedUserId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      selected
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                        : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.name || u.email}</p>
                      <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                        {u.email}
                      </p>
                    </div>
                    {selected && <FiCheck size={16} className="shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          <div>
            <label htmlFor="transfer-note" className="mb-1.5 block text-sm font-medium">
              Catatan (Opsional)
            </label>
            <input
              id="transfer-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. Revisi dokumen tugas minggu ini"
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>

          <div>
            <label
              htmlFor="transfer-expiry"
              className="mb-1.5 block text-sm font-medium"
            >
              Batas Waktu
            </label>
            <select
              id="transfer-expiry"
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            >
              <option value="">Tanpa batas waktu</option>
              <option value="24">24 jam</option>
              <option value="168">7 hari</option>
              <option value="720">30 hari</option>
            </select>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedUserId}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <FiSend size={15} />
            <span>{submitting ? "Mengirim..." : "Kirim Sekarang"}</span>
          </button>
        </form>
      )}
    </Modal>
  );
}
