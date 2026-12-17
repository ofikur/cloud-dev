"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  FiAlertTriangle,
  FiCheck,
  FiCopy,
  FiExternalLink,
  FiEyeOff,
  FiKey,
  FiLink,
  FiPlus,
  FiShield,
  FiSlash,
  FiTrash2,
  FiUserCheck,
  FiUserX,
  FiUsers,
} from "react-icons/fi";
import {
  AccessRequestItem,
  BlockedHashItem,
  CloudUser,
  ContentReportItem,
  InviteRecord,
} from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import Modal from "@/components/Modal";
import { copyToClipboardWithToast, mutateWithToast } from "@/lib/clientActions";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { formatBytes, formatDateTime } from "@/lib/format";
import { toast } from "@/lib/toastStore";
import { useCloudSession } from "@/lib/useCloudSession";

interface ActiveShareSummary {
  id: string;
  slug: string;
  download_count: number;
  max_downloads: number | null;
  expires_at: string | null;
  created_at: string;
  creator?: { id: string; email: string; name: string | null } | null;
  file?: { id: string; name: string; mime_type: string; size_bytes: number } | null;
}

interface RecentChannelPostSummary {
  id: string;
  channel_id: string;
  sender_id: string;
  message: string | null;
  file_name: string | null;
  size_bytes: number | null;
  is_sensitive: boolean;
  created_at: string;
  sender?: { id: string; email: string; name: string | null } | null;
  channel?: { id: string; name: string } | null;
}

interface AdminCacheState {
  invites: InviteRecord[];
  members: CloudUser[];
  requests: AccessRequestItem[];
  reports: ContentReportItem[];
  activeShares: ActiveShareSummary[];
  recentChannelPosts: RecentChannelPostSummary[];
  blockedHashes: BlockedHashItem[];
}

type AdminTab = "requests" | "members" | "moderation" | "invites";

const REPORT_TARGET_LABEL: Record<string, string> = {
  upload_file: "Unggahan Drive",
  channel_post: "Kiriman Channel",
  share_link: "Link Publik",
  transfer: "Kirim Antar User",
};

export default function AdminPage() {
  const { user, refresh: refreshSession } = useCloudSession();
  const initialAdmin = getCachedData<AdminCacheState>("admin:all");

  const [tab, setTab] = useState<AdminTab>("requests");
  const [invites, setInvites] = useState<InviteRecord[]>(
    initialAdmin?.invites ?? [],
  );
  const [members, setMembers] = useState<CloudUser[]>(
    initialAdmin?.members ?? [],
  );
  const [requests, setRequests] = useState<AccessRequestItem[]>(
    initialAdmin?.requests ?? [],
  );
  const [reports, setReports] = useState<ContentReportItem[]>(
    initialAdmin?.reports ?? [],
  );
  const [activeShares, setActiveShares] = useState<ActiveShareSummary[]>(
    initialAdmin?.activeShares ?? [],
  );
  const [recentChannelPosts, setRecentChannelPosts] = useState<
    RecentChannelPostSummary[]
  >(initialAdmin?.recentChannelPosts ?? []);
  const [blockedHashes, setBlockedHashes] = useState<BlockedHashItem[]>(
    initialAdmin?.blockedHashes ?? [],
  );

  const [loading, setLoading] = useState(!initialAdmin);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [allowedEmail, setAllowedEmail] = useState("");
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresInHours, setExpiresInHours] = useState("168");
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [approveQuotaGb, setApproveQuotaGb] = useState("20");
  const [banModalUser, setBanModalUser] = useState<CloudUser | null>(null);
  const [banReason, setBanReason] = useState("");
  const [newHashInput, setNewHashInput] = useState("");
  const [newHashReason, setNewHashReason] = useState("");

  const loadAdminData = useCallback(async () => {
    const existing = getCachedData<AdminCacheState>("admin:all");
    if (existing) {
      setInvites(existing.invites);
      setMembers(existing.members);
      setRequests(existing.requests);
      setReports(existing.reports);
      setActiveShares(existing.activeShares);
      setRecentChannelPosts(existing.recentChannelPosts);
      setBlockedHashes(existing.blockedHashes ?? []);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [invRes, reqRes, repRes] = await Promise.all([
        fetch("/api/invites", { cache: "no-store" }),
        fetch("/api/admin/requests", { cache: "no-store" }),
        fetch("/api/admin/reports", { cache: "no-store" }),
      ]);
      const [invJson, reqJson, repJson] = await Promise.all([
        invRes.json(),
        reqRes.json(),
        repRes.json(),
      ]);
      if (!invRes.ok || !reqRes.ok || !repRes.ok) {
        throw new Error(
          invJson.message ??
            reqJson.message ??
            repJson.message ??
            "Gagal memuat data admin.",
        );
      }
      const nextAdmin: AdminCacheState = {
        invites: invJson.invites ?? [],
        members: invJson.users ?? [],
        requests: reqJson.requests ?? [],
        reports: repJson.reports ?? [],
        activeShares: repJson.activeShares ?? [],
        recentChannelPosts: repJson.recentChannelPosts ?? [],
        blockedHashes: repJson.blockedHashes ?? [],
      };
      setCachedData("admin:all", nextAdmin);
      setInvites(nextAdmin.invites);
      setMembers(nextAdmin.members);
      setRequests(nextAdmin.requests);
      setReports(nextAdmin.reports);
      setActiveShares(nextAdmin.activeShares);
      setRecentChannelPosts(nextAdmin.recentChannelPosts);
      setBlockedHashes(nextAdmin.blockedHashes);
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

  const handleReviewRequest = async (
    requestId: string,
    action: "approve" | "reject",
  ) => {
    setBusyId(requestId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/requests/${requestId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          quotaGb: Number(approveQuotaGb) || 20,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal memproses permintaan.");
      }
      toast.success(
        action === "approve"
          ? "Permintaan akses disetujui (ACC)."
          : "Permintaan akses ditolak.",
      );
      await Promise.all([loadAdminData(), refreshSession()]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memproses permintaan.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banModalUser) return;
    setBusyId(banModalUser.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${banModalUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: false,
          banReason: banReason.trim() || "Dibanned oleh admin CloudODev.",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Gagal membanned akun.");
      const targetEmail = banModalUser.email;
      setBanModalUser(null);
      setBanReason("");
      toast.success(`Akun ${targetEmail} berhasil dibekukan (ban).`);
      await loadAdminData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal membanned akun.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnbanMember = async (member: CloudUser) => {
    setBusyId(member.id);
    try {
      const { ok } = await mutateWithToast(
        `/api/admin/users/${member.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: true }),
        },
        `Akses akun ${member.email} berhasil dipulihkan.`,
        "Gagal memulihkan akses akun.",
      );
      if (ok) {
        await loadAdminData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (
    reportId: string,
    action: "takedown" | "dismiss",
    banUser = false,
    blockHash = true,
  ) => {
    setBusyId(reportId);
    try {
      const successMsg =
        action === "takedown"
          ? banUser
            ? "Konten dihapus, hash diblokir, dan akun dibekukan."
            : "Konten dihapus & hash diblokir."
          : "Laporan ditandai diabaikan.";
      const { ok } = await mutateWithToast(
        `/api/admin/reports/${reportId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, banUser, blockHash }),
        },
        successMsg,
        "Gagal memproses laporan moderasi.",
      );
      if (ok) {
        await Promise.all([loadAdminData(), refreshSession()]);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleProactiveModerate = async (
    action: "revoke_share" | "delete_channel_post" | "flag_sensitive_post",
    targetId: string,
    isSensitive?: boolean,
    blockHash = false,
  ) => {
    setBusyId(targetId);
    try {
      const successMsg =
        action === "revoke_share"
          ? "Link berbagi publik dicabut."
          : action === "delete_channel_post"
            ? "Kiriman channel dihapus & hash diblokir."
            : isSensitive
              ? "Blur sensitif diaktifkan."
              : "Blur sensitif dilepas.";
      const { ok } = await mutateWithToast(
        "/api/admin/reports",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, targetId, isSensitive, blockHash }),
        },
        successMsg,
        "Gagal melakukan moderasi.",
      );
      if (ok) {
        await loadAdminData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBlockHashSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHashInput.trim()) return;
    setError(null);
    setBusyId("block-hash");
    try {
      const res = await fetch("/api/admin/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "block_hash",
          sha256Hash: newHashInput.trim(),
          reason: newHashReason.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal menambahkan hash blokir.");
      }
      setNewHashInput("");
      setNewHashReason("");
      toast.success("SHA-256 hash ditambahkan ke daftar blokir.");
      await loadAdminData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menambahkan hash blokir.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblockHash = async (sha256Hash: string) => {
    setBusyId(sha256Hash);
    try {
      const { ok } = await mutateWithToast(
        "/api/admin/reports",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "unblock_hash", sha256Hash }),
        },
        "Blokir hash dibuka.",
        "Gagal membuka blokir hash.",
      );
      if (ok) {
        await loadAdminData();
      }
    } finally {
      setBusyId(null);
    }
  };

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
      toast.success("Link undangan berhasil dibuat.");
      await loadAdminData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal membuat undangan.";
      setError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteInvite = async (id: string) => {
    const { ok } = await mutateWithToast(
      `/api/invites/${id}`,
      { method: "DELETE" },
      "Undangan dihapus.",
      "Gagal menghapus undangan.",
    );
    if (ok) {
      setInvites((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleCopyInviteUrl = async (invite: InviteRecord) => {
    const url = `${window.location.origin}/invite/${invite.code}`;
    const copied = await copyToClipboardWithToast(
      url,
      "Link undangan disalin ke clipboard.",
    );
    if (copied) {
      setCopiedId(invite.id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const pendingRequestsCount = requests.filter((r) => r.status === "pending").length;
  const openReportsCount = reports.filter((r) => r.status === "open").length;

  return (
    <AppShell>
      {user && user.role !== "admin" ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center dark:border-neutral-800 dark:bg-[#18181b]">
          <h1 className="text-base font-semibold">Akses Dibatasi</h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Halaman ini hanya tersedia untuk admin CloudODev.
          </p>
          <Link
            href="/home"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
          >
            Kembali ke Beranda
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              <FiShield size={20} className="text-blue-600 dark:text-blue-400" />
              <span>Panel Admin & Moderasi</span>
            </h1>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              ACC atau tolak pendaftar baru, ban akun bermasalah, dan pantau laporan konten sensitif.
            </p>
          </div>

          {/* Admin Section Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setTab("requests")}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                tab === "requests"
                  ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-300"
              }`}
            >
              <FiUserCheck size={14} />
              <span>Permintaan Akses</span>
              {pendingRequestsCount > 0 && (
                <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {pendingRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab("members")}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                tab === "members"
                  ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-300"
              }`}
            >
              <FiUsers size={14} />
              <span>Anggota & Ban ({members.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("moderation")}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                tab === "moderation"
                  ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-300"
              }`}
            >
              <FiAlertTriangle size={14} />
              <span>Moderasi Sensitif</span>
              {openReportsCount > 0 && (
                <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {openReportsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab("invites")}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                tab === "invites"
                  ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                  : "border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-300"
              }`}
            >
              <FiKey size={14} />
              <span>Undangan ({invites.length})</span>
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400"
            >
              {error}
            </p>
          )}

          {loading ? (
            <p className="py-8 text-center text-sm text-neutral-500">
              Memuat data admin...
            </p>
          ) : tab === "requests" ? (
            /* TAB 1: ACCESS REQUESTS (ACC / TOLAK) */
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-[#f8fafd] px-4 py-3 dark:border-neutral-800 dark:bg-[#1e1f20]">
                <p className="text-xs text-neutral-700 dark:text-neutral-300">
                  Siapa saja yang mencoba login Google tanpa undangan akan muncul otomatis di daftar ini untuk Anda ACC atau Tolak.
                </p>
                <div className="flex items-center gap-2 text-xs">
                  <label htmlFor="acc-quota" className="font-medium">
                    Kuota default ACC:
                  </label>
                  <select
                    id="acc-quota"
                    value={approveQuotaGb}
                    onChange={(e) => setApproveQuotaGb(e.target.value)}
                    className="min-h-[34px] rounded-lg border border-neutral-300 bg-white px-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                  >
                    <option value="10">10 GB</option>
                    <option value="20">20 GB</option>
                    <option value="50">50 GB</option>
                    <option value="100">100 GB</option>
                  </select>
                </div>
              </div>

              {requests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-neutral-300 p-8 text-center text-xs text-neutral-500 dark:border-neutral-700">
                  Belum ada permintaan akses login yang masuk.
                </div>
              ) : (
                <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                  {requests.map((reqItem) => {
                    const isPending = reqItem.status === "pending";
                    return (
                      <div
                        key={reqItem.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          {reqItem.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={reqItem.avatar_url}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                              {(reqItem.name || reqItem.email).charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold">
                                {reqItem.name || reqItem.email}
                              </p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  reqItem.status === "approved"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : reqItem.status === "rejected"
                                      ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                                      : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                }`}
                              >
                                {reqItem.status === "approved"
                                  ? "Di-ACC"
                                  : reqItem.status === "rejected"
                                    ? "Ditolak"
                                    : "Menunggu"}
                              </span>
                            </div>
                            <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                              {reqItem.email} · {formatDateTime(reqItem.created_at)}
                            </p>
                            {reqItem.reason && (
                              <p className="mt-1 rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs text-neutral-800 dark:bg-neutral-900 dark:text-neutral-200">
                                Pesan: {reqItem.reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {reqItem.status !== "approved" && (
                            <button
                              type="button"
                              disabled={busyId === reqItem.id}
                              onClick={() =>
                                void handleReviewRequest(reqItem.id, "approve")
                              }
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              <FiUserCheck size={14} />
                              <span>{isPending ? "ACC" : "ACC Ulang"}</span>
                            </button>
                          )}
                          {reqItem.status !== "rejected" && (
                            <button
                              type="button"
                              disabled={busyId === reqItem.id}
                              onClick={() =>
                                void handleReviewRequest(reqItem.id, "reject")
                              }
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-3.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                            >
                              <FiUserX size={14} />
                              <span>Tolak</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : tab === "members" ? (
            /* TAB 2: MEMBERS & BAN MANAGEMENT */
            <section className="space-y-3">
              <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {member.name || member.email}
                        </p>
                        <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                          {member.role}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            member.is_active
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                          }`}
                        >
                          {member.is_active ? "Aktif" : "Banned"}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {member.email} · Terpakai {formatBytes(member.used_bytes)} /{" "}
                        {formatBytes(member.quota_bytes)}
                      </p>
                      {!member.is_active && member.ban_reason && (
                        <p className="text-xs text-red-700 dark:text-red-400">
                          Alasan ban: {member.ban_reason}
                        </p>
                      )}
                    </div>

                    {member.id !== user?.id && (
                      member.is_active ? (
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() => {
                            setBanModalUser(member);
                            setBanReason("");
                          }}
                          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-red-200 px-3.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <FiSlash size={14} />
                          <span>Ban Akun</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() => void handleUnbanMember(member)}
                          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                          <FiUserCheck size={14} />
                          <span>Buka Ban</span>
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            </section>
          ) : tab === "moderation" ? (
            /* TAB 3: SENSITIVE CONTENT MODERATION */
            <div className="space-y-6">
              {/* Incoming Reports */}
              <section className="space-y-2.5">
                <h2 className="text-sm font-semibold">
                  Laporan Konten Sensitif ({reports.length})
                </h2>
                {reports.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-500 dark:border-neutral-700">
                    Belum ada laporan konten sensitif dari pengguna.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                    {reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-red-700 dark:bg-red-950/60 dark:text-red-300">
                              {rep.category}
                            </span>
                            <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                              {REPORT_TARGET_LABEL[rep.target_type] ?? rep.target_type}
                            </span>
                            {!rep.reporter_id &&
                              rep.reporter_email === "Sistem Deteksi Otomatis" && (
                                <span className="rounded bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                                  Auto-Deteksi
                                </span>
                              )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                rep.status === "open"
                                  ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                              }`}
                            >
                              {rep.status === "open"
                                ? "Perlu Tinjauan"
                                : rep.status === "action_taken"
                                  ? "Ditindak"
                                  : "Diabaikan"}
                            </span>
                          </div>
                          <p className="truncate text-sm font-semibold">
                            {rep.file_name || "Konten Terlapor"}
                          </p>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400">
                            Dilaporkan oleh: {rep.reporter?.email || rep.reporter_email || "Pengunjung link"}
                            {rep.reported_user
                              ? ` · Pengunggah: ${rep.reported_user.email}`
                              : ""}
                            {" · "}
                            {formatDateTime(rep.created_at)}
                          </p>
                          {rep.details && (
                            <p className="rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs text-neutral-800 dark:bg-neutral-900 dark:text-neutral-200">
                              Detail: {rep.details}
                            </p>
                          )}
                        </div>

                        {rep.status === "open" && (
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() =>
                                void handleResolveReport(rep.id, "takedown", false, true)
                              }
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-amber-600 px-3 text-xs font-medium text-white hover:bg-amber-700"
                            >
                              <FiTrash2 size={13} />
                              <span>Hapus &amp; Blokir Hash</span>
                            </button>
                            {rep.reported_user_id &&
                              rep.reported_user_id !== user?.id && (
                                <button
                                  type="button"
                                  disabled={busyId === rep.id}
                                  onClick={() =>
                                    void handleResolveReport(rep.id, "takedown", true, true)
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
                                >
                                  <FiSlash size={13} />
                                  <span>Hapus &amp; Ban</span>
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={busyId === rep.id}
                              onClick={() =>
                                void handleResolveReport(rep.id, "dismiss", false, false)
                              }
                              className="min-h-[38px] rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                            >
                              Abaikan
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Proactive Monitor: Active Public Share Links */}
              <section className="space-y-2.5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <FiLink size={15} />
                  <span>Pantau Link Publik Aktif ({activeShares.length})</span>
                </h2>
                {activeShares.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-neutral-300 p-5 text-xs text-neutral-500 dark:border-neutral-700">
                    Tidak ada tautan berbagi publik yang aktif.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                    {activeShares.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {s.file?.name || s.slug}
                          </p>
                          <p className="truncate text-xs text-neutral-500">
                            Oleh: {s.creator?.email} · Unduhan: {s.download_count}
                            {s.max_downloads ? `/${s.max_downloads}` : ""} ·{" "}
                            {formatDateTime(s.created_at)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Link
                            href={`/s/${s.slug}`}
                            target="_blank"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-neutral-300 px-2.5 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                          >
                            <FiExternalLink size={13} />
                            <span>Buka</span>
                          </Link>
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() =>
                              void handleProactiveModerate("revoke_share", s.id)
                            }
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
                          >
                            <FiSlash size={13} />
                            <span>Cabut Link</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Proactive Monitor: Recent Channel Posts */}
              <section className="space-y-2.5">
                <h2 className="text-sm font-semibold">
                  Pantau Kiriman Channel Terbaru ({recentChannelPosts.length})
                </h2>
                {recentChannelPosts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-neutral-300 p-5 text-xs text-neutral-500 dark:border-neutral-700">
                    Belum ada kiriman di channel.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                    {recentChannelPosts.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                              #{p.channel?.name || "channel"}
                            </span>
                            {p.is_sensitive && (
                              <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Sensitif / Blur
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-sm font-medium">
                            {p.file_name || p.message || "Kiriman"}
                          </p>
                          <p className="truncate text-xs text-neutral-500">
                            Pengirim: {p.sender?.email} · {formatDateTime(p.created_at)}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() =>
                              void handleProactiveModerate(
                                "flag_sensitive_post",
                                p.id,
                                !p.is_sensitive,
                              )
                            }
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-300 px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-950/40"
                          >
                            <FiEyeOff size={13} />
                            <span>
                              {p.is_sensitive ? "Lepas Blur" : "Blur Sensitif"}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() =>
                              void handleProactiveModerate(
                                "delete_channel_post",
                                p.id,
                                undefined,
                                true,
                              )
                            }
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                          >
                            <FiTrash2 size={13} />
                            <span>Hapus &amp; Blokir Hash</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* SHA-256 Hash Blocklist (Auto-Reject Upload) */}
              <section className="space-y-3">
                <div>
                  <h2 className="text-sm font-semibold">
                    Daftar Hash File Diblokir ({blockedHashes.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    File dengan SHA-256 di daftar ini otomatis ditolak saat siapa pun mencoba mengunggahnya kembali.
                  </p>
                </div>

                <form
                  onSubmit={handleBlockHashSubmit}
                  className="grid gap-2.5 rounded-xl border border-neutral-200 bg-white p-3.5 dark:border-neutral-800 dark:bg-[#18181b] sm:grid-cols-[1fr_1fr_auto]"
                >
                  <input
                    type="text"
                    value={newHashInput}
                    onChange={(e) => setNewHashInput(e.target.value)}
                    placeholder="SHA-256 hex (64 karakter)"
                    className="min-h-[38px] rounded-lg border border-neutral-300 bg-white px-3 font-mono text-xs dark:border-neutral-700 dark:bg-neutral-900"
                  />
                  <input
                    type="text"
                    value={newHashReason}
                    onChange={(e) => setNewHashReason(e.target.value)}
                    placeholder="Alasan blokir (opsional)"
                    className="min-h-[38px] rounded-lg border border-neutral-300 bg-white px-3 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                  />
                  <button
                    type="submit"
                    disabled={busyId === "block-hash"}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Blokir Hash
                  </button>
                </form>

                {blockedHashes.length > 0 && (
                  <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                    {blockedHashes.map((item) => (
                      <div
                        key={item.sha256_hash}
                        className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                            {item.sha256_hash}
                          </p>
                          <p className="truncate text-xs text-neutral-500">
                            {item.file_name ? `${item.file_name} · ` : ""}
                            {item.reason || "Diblokir administrator"} ·{" "}
                            {formatDateTime(item.created_at)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === item.sha256_hash}
                          onClick={() => void handleUnblockHash(item.sha256_hash)}
                          className="min-h-[34px] shrink-0 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                        >
                          Buka Blokir
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* TAB 4: INVITES */
            <div className="space-y-6">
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
                      <span>
                        {creating ? "Membuat..." : "Terbitkan Kode Undangan"}
                      </span>
                    </button>
                  </div>
                </form>
              </section>

              <section className="space-y-2">
                <h2 className="text-sm font-semibold">
                  Daftar Undangan ({invites.length})
                </h2>
                {invites.length === 0 ? (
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
                              {copiedId === invite.id
                                ? "Link Disalin"
                                : "Salin Link"}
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
            </div>
          )}
        </div>
      )}

      {/* Ban User Modal */}
      <Modal
        open={Boolean(banModalUser)}
        onClose={() => setBanModalUser(null)}
        title={banModalUser ? `Ban Akun ${banModalUser.email}` : "Ban Akun"}
      >
        <form onSubmit={handleBanSubmit} className="space-y-4">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Pengguna yang dibanned akan langsung dikeluarkan dari seluruh fitur Drive, Channel, dan Kiriman serta tidak dapat masuk kembali sebelum ban dibuka.
          </p>
          <div>
            <label htmlFor="ban-reason" className="mb-1.5 block text-sm font-medium">
              Alasan Ban (ditampilkan ke pengguna)
            </label>
            <textarea
              id="ban-reason"
              rows={2}
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Mis. Mengirim konten sensitif / melanggar ketentuan layanan."
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>
          <button
            type="submit"
            disabled={Boolean(busyId)}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            <FiSlash size={15} />
            <span>Konfirmasi Ban Akun</span>
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
