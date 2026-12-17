"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FiCheck, FiCopy, FiPlus, FiTrash2 } from "react-icons/fi";
import { CloudUser, InviteRecord } from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { formatBytes, formatDateTime } from "@/lib/format";
import { useCloudSession } from "@/lib/useCloudSession";

export default function AdminPage() {
  const { user } = useCloudSession();
  const initialAdmin = getCachedData<{ invites: InviteRecord[]; members: CloudUser[] }>("admin:all");
  const [invites, setInvites] = useState<InviteRecord[]>(initialAdmin?.invites ?? []);
  const [members, setMembers] = useState<CloudUser[]>(initialAdmin?.members ?? []);
  const [loading, setLoading] = useState(!initialAdmin);
  const [error, setError] = useState<string | null>(null);

  const [allowedEmail, setAllowedEmail] = useState("");
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresInHours, setExpiresInHours] = useState("168");
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    const existing = getCachedData<{ invites: InviteRecord[]; members: CloudUser[] }>("admin:all");
    if (existing) {
      setInvites(existing.invites);
      setMembers(existing.members);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch("/api/invites", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal memuat data admin.");
      }
      const nextAdmin = {
        invites: json.invites ?? [],
        members: json.users ?? [],
      };
      setCachedData("admin:all", nextAdmin);
      setInvites(nextAdmin.invites);
      setMembers(nextAdmin.members);
    } catch (err) {
      if (!existing) {
        setError(err instanceof Error ? err.message : "Gagal memuat data.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") {
      void loadAdminData();
    }
  }, [loadAdminData, user?.role]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowedEmail: allowedEmail.trim() || undefined,
          note: note.trim() || undefined,
          maxUses: Number(maxUses) || 1,
          expiresInHours: expiresInHours ? Number(expiresInHours) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal membuat undangan.");
      }
      setAllowedEmail("");
      setNote("");
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat undangan.");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteInvite = async (id: string) => {
    const res = await fetch(`/api/invites/${id}`, { method: "DELETE" });
    if (res.ok) {
      setInvites((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleCopyInviteUrl = async (invite: InviteRecord) => {
    const url = `${window.location.origin}/invite/${invite.code}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(invite.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleToggleUserActive = async (member: CloudUser) => {
    const res = await fetch(`/api/admin/users/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !member.is_active }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  };

  return (
    <AppShell>
      {user && user.role !== "admin" ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center dark:border-neutral-800 dark:bg-[#18181b]">
          <h1 className="text-base font-semibold">Akses Dibatasi</h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Halaman ini hanya tersedia untuk admin CloudODev.
          </p>
          <Link
            href="/drive"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
          >
            Kembali ke Drive
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Panel Admin & Undangan
            </h1>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              Terbitkan kode undangan dan kelola kuota anggota cloud.
            </p>
          </div>

          <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#18181b]">
            <h2 className="mb-4 text-sm font-semibold">Buat Undangan Baru</h2>
            <form
              onSubmit={handleCreateInvite}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="invite-email"
                  className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Email Khusus (Opsional)
                </label>
                <input
                  id="invite-email"
                  type="email"
                  value={allowedEmail}
                  onChange={(e) => setAllowedEmail(e.target.value)}
                  placeholder="teman@gmail.com"
                  className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
                />
              </div>

              <div>
                <label
                  htmlFor="invite-note"
                  className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="invite-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Mis. Akun rekan tim"
                  className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
                />
              </div>

              <div>
                <label
                  htmlFor="invite-uses"
                  className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Maksimal Pemakaian
                </label>
                <input
                  id="invite-uses"
                  type="number"
                  min={1}
                  max={100}
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
                />
              </div>

              <div>
                <label
                  htmlFor="invite-exp"
                  className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Masa Berlaku
                </label>
                <select
                  id="invite-exp"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
                >
                  <option value="24">24 jam</option>
                  <option value="168">7 hari</option>
                  <option value="720">30 hari</option>
                  <option value="">Tanpa batas waktu</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <FiPlus size={16} />
                  <span>{creating ? "Membuat..." : "Terbitkan Kode Undangan"}</span>
                </button>
              </div>
            </form>
          </section>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
            >
              {error}
            </p>
          )}

          {/* Invites List */}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">
              Daftar Undangan ({invites.length})
            </h2>
            {loading ? (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Memuat undangan...
              </p>
            ) : invites.length === 0 ? (
              <p className="rounded-xl border border-dashed border-neutral-300 bg-white p-5 text-xs text-neutral-600 dark:border-neutral-700 dark:bg-[#18181b] dark:text-neutral-400">
                Belum ada kode undangan diterbitkan.
              </p>
            ) : (
              <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                {invites.map((invite) => (
                  <div
                    key={invite.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold">
                        {invite.code}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                        Dipakai {invite.used_count}/{invite.max_uses}
                        {invite.allowed_email
                          ? ` · Khusus ${invite.allowed_email}`
                          : ""}
                        {invite.note ? ` · ${invite.note}` : ""}
                        {invite.expires_at
                          ? ` · Exp ${formatDateTime(invite.expires_at)}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteUrl(invite)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                      >
                        {copiedId === invite.id ? (
                          <FiCheck size={14} />
                        ) : (
                          <FiCopy size={14} />
                        )}
                        <span>
                          {copiedId === invite.id ? "Link Disalin" : "Salin Link"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteInvite(invite.id)}
                        aria-label={`Hapus kode undangan ${invite.code}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-neutral-300 text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <FiTrash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Members List */}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">
              Anggota Terdaftar ({members.length})
            </h2>
            {!loading && (
              <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {member.name || member.email}{" "}
                        <span className="text-xs font-normal text-neutral-600 dark:text-neutral-400">
                          ({member.role})
                        </span>
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {member.email} · Terpakai{" "}
                        {formatBytes(member.used_bytes)} /{" "}
                        {formatBytes(member.quota_bytes)} ·{" "}
                        {member.is_active ? "Aktif" : "Nonaktif"}
                      </p>
                    </div>
                    {member.id !== user?.id && (
                      <button
                        type="button"
                        onClick={() => void handleToggleUserActive(member)}
                        className="min-h-[44px] rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                      >
                        {member.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
