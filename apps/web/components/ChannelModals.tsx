"use client";

import { useEffect, useState } from "react";
import {
  FiCheck,
  FiCopy,
  FiRefreshCw,
  FiSettings,
  FiShield,
  FiTrash2,
  FiUserPlus,
  FiUsers,
} from "react-icons/fi";
import {
  CloudChannelInviteItem,
  CloudChannelItem,
  CloudChannelMemberItem,
} from "@ofikur-cloud/shared";

import Modal from "./Modal";
import { copyToClipboardWithToast, mutateWithToast } from "@/lib/clientActions";
import { toast } from "@/lib/toastStore";

interface LookupUser {
  id: string;
  email: string;
  name: string | null;
}

interface CreateChannelModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (channel: CloudChannelItem) => void;
}

export function CreateChannelModal({
  open,
  onClose,
  onCreated,
}: CreateChannelModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [allowMemberPost, setAllowMemberPost] = useState(true);
  const [users, setUsers] = useState<LookupUser[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [extraEmails, setExtraEmails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setDescription("");
    setAllowMemberPost(true);
    setSelectedIds([]);
    setExtraEmails("");
    setError(null);

    fetch("/api/users/lookup", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { users: [] }))
      .then((json) => setUsers(json.users ?? []))
      .catch(() => setUsers([]));
  }, [open]);

  const toggleUser = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const inviteEmails = extraEmails
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.includes("@"));

      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          allowMemberPost,
          inviteUserIds: selectedIds,
          inviteEmails,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.channel) {
        throw new Error(json.message ?? "Gagal membuat channel.");
      }
      toast.success(`Channel #${json.channel.name} berhasil dibuat.`);
      onCreated(json.channel);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat channel.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Buat Channel Publik Baru">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="ch-name" className="mb-1.5 block text-sm font-medium">
            Nama Channel
          </label>
          <input
            id="ch-name"
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mis. aset-tim atau file-kuliah"
            className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
          />
        </div>

        <div>
          <label htmlFor="ch-desc" className="mb-1.5 block text-sm font-medium">
            Deskripsi (opsional)
          </label>
          <input
            id="ch-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Berbagi dokumen dan foto proyek bersama..."
            className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
          />
        </div>

        {users.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm font-medium">
              Undang Anggota CloudODev (opsional)
            </p>
            <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-neutral-200 p-2 dark:border-neutral-800">
              {users.map((u) => {
                const checked = selectedIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className="flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleUser(u.id)}
                      className="h-4 w-4 accent-blue-600"
                    />
                    <span className="min-w-0 truncate text-xs">
                      <strong className="font-medium text-neutral-900 dark:text-neutral-100">
                        {u.name || u.email}
                      </strong>{" "}
                      <span className="text-neutral-500">({u.email})</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="ch-invite-emails"
            className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            Undang via Email (pisahkan dengan koma, opsional)
          </label>
          <input
            id="ch-invite-emails"
            type="text"
            value={extraEmails}
            onChange={(e) => setExtraEmails(e.target.value)}
            placeholder="teman@gmail.com, rekan@gmail.com"
            className="min-h-[42px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
          />
        </div>

        <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={allowMemberPost}
            onChange={(e) => setAllowMemberPost(e.target.checked)}
            className="h-4 w-4 accent-blue-600"
          />
          <span>Izinkan semua anggota mengirim file & pesan chat</span>
        </label>

        {error && (
          <p className="text-xs font-medium text-red-700 dark:text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {submitting ? "Membuat Channel..." : "Buat Channel"}
        </button>
      </form>
    </Modal>
  );
}

interface ChannelMembersModalProps {
  open: boolean;
  onClose: () => void;
  channel: CloudChannelItem | null;
  currentUserId: string;
  isGlobalAdmin?: boolean;
  initialTab?: "members" | "settings";
  onUpdated: () => void;
  onDeleted: (channelId: string) => void;
}

export function ChannelMembersModal({
  open,
  onClose,
  channel,
  currentUserId,
  isGlobalAdmin = false,
  initialTab = "members",
  onUpdated,
  onDeleted,
}: ChannelMembersModalProps) {
  const [modalTab, setModalTab] = useState<"members" | "settings">(initialTab);
  const [members, setMembers] = useState<CloudChannelMemberItem[]>([]);
  const [invites, setInvites] = useState<CloudChannelInviteItem[]>([]);
  const [channelData, setChannelData] = useState<CloudChannelItem | null>(channel);
  const [lookupUsers, setLookupUsers] = useState<LookupUser[]>([]);
  const [userQuery, setUserQuery] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [editName, setEditName] = useState(channel?.name ?? "");
  const [editDescription, setEditDescription] = useState(channel?.description ?? "");
  const [editAllowMemberPost, setEditAllowMemberPost] = useState(
    channel?.allow_member_post ?? true,
  );
  const [confirmDeleteChannel, setConfirmDeleteChannel] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOwner = channelData?.my_role === "owner";
  const canManage =
    isOwner || channelData?.my_role === "admin" || isGlobalAdmin;
  const canPromoteRoles = isOwner || isGlobalAdmin;

  const loadDetails = async () => {
    if (!channel) return;
    setLoading(true);
    setError(null);
    try {
      const [detailRes, usersRes] = await Promise.all([
        fetch(`/api/channels/${channel.id}`, { cache: "no-store" }),
        fetch("/api/users/lookup", { cache: "no-store" }),
      ]);
      const [detailJson, usersJson] = await Promise.all([
        detailRes.json(),
        usersRes.json(),
      ]);
      if (!detailRes.ok) {
        throw new Error(detailJson.message ?? "Gagal memuat detail channel.");
      }
      setChannelData(detailJson.channel);
      setEditName(detailJson.channel?.name ?? "");
      setEditDescription(detailJson.channel?.description ?? "");
      setEditAllowMemberPost(detailJson.channel?.allow_member_post ?? true);
      setMembers(detailJson.members ?? []);
      setInvites(detailJson.invites ?? []);
      setLookupUsers(usersJson.users ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !channel) return;
    setModalTab(initialTab);
    setChannelData(channel);
    setEditName(channel.name);
    setEditDescription(channel.description ?? "");
    setEditAllowMemberPost(channel.allow_member_post);
    setConfirmDeleteChannel(false);
    setStatusMessage(null);
    setError(null);
    setEmailInput("");
    setUserQuery("");
    void loadDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, channel?.id, initialTab]);

  const inviteByUserId = async (userId: string) => {
    if (!channelData) return;
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/channels/${channelData.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Gagal mengundang user.");
      setStatusMessage("User berhasil ditambahkan ke channel.");
      await loadDetails();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengundang.");
    } finally {
      setBusy(false);
    }
  };

  const inviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelData || !emailInput.trim()) return;
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/channels/${channelData.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message ?? "Gagal mengundang email.");
      setEmailInput("");
      const msg = json.message ?? "User berhasil diundang ke channel.";
      setStatusMessage(msg);
      toast.success(msg);
      await loadDetails();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengundang email.");
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (targetUserId: string) => {
    if (!channelData) return;
    setBusy(true);
    try {
      const isSelf = targetUserId === currentUserId;
      const { ok } = await mutateWithToast(
        `/api/channels/${channelData.id}/members?userId=${encodeURIComponent(targetUserId)}`,
        { method: "DELETE" },
        isSelf
          ? `Anda keluar dari #${channelData.name}.`
          : "Anggota dikeluarkan dari channel.",
        "Gagal memproses anggota channel.",
      );
      if (ok) {
        if (isSelf) {
          onClose();
          onDeleted(channelData.id);
        } else {
          await loadDetails();
          onUpdated();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const rotateInviteCode = async () => {
    if (!channelData) return;
    setBusy(true);
    try {
      const { ok } = await mutateWithToast(
        `/api/channels/${channelData.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rotateInviteCode: true }),
        },
        "Kode tautan undangan diperbarui.",
        "Gagal memperbarui link undangan.",
      );
      if (ok) {
        await loadDetails();
        setStatusMessage("Kode tautan undangan diperbarui.");
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleMemberRole = async (
    targetUserId: string,
    nextRole: "admin" | "member",
  ) => {
    if (!channelData) return;
    setBusy(true);
    setError(null);
    try {
      const { ok } = await mutateWithToast(
        `/api/channels/${channelData.id}/members`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: targetUserId, role: nextRole }),
        },
        nextRole === "admin"
          ? "Anggota diangkat menjadi Admin Channel."
          : "Role Admin diturunkan menjadi Anggota.",
        "Gagal mengubah role anggota.",
      );
      if (ok) {
        await loadDetails();
        onUpdated();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelData || !editName.trim()) return;
    setBusy(true);
    setError(null);
    setStatusMessage(null);
    try {
      const { ok, data } = await mutateWithToast(
        `/api/channels/${channelData.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: editName.trim(),
            description: editDescription.trim() || null,
            allowMemberPost: editAllowMemberPost,
          }),
        },
        "Pengaturan channel diperbarui.",
        "Gagal memperbarui channel.",
      );
      if (!ok) {
        if (typeof data.message === "string") setError(data.message);
        return;
      }
      setStatusMessage("Perubahan pengaturan channel tersimpan.");
      await loadDetails();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChannel = async () => {
    if (!channelData) return;
    setBusy(true);
    try {
      const { ok } = await mutateWithToast(
        `/api/channels/${channelData.id}`,
        { method: "DELETE" },
        `Channel #${channelData.name} berhasil dihapus.`,
        "Gagal menghapus channel.",
      );
      if (ok) {
        onClose();
        onDeleted(channelData.id);
      }
    } finally {
      setBusy(false);
    }
  };

  const joinUrl =
    channelData && typeof window !== "undefined"
      ? `${window.location.origin}/channels/join/${channelData.invite_code}`
      : channelData
        ? `/channels/join/${channelData.invite_code}`
        : "";

  const memberUserIds = new Set(members.map((m) => m.user_id));
  const availableUsers = lookupUsers.filter(
    (u) =>
      !memberUserIds.has(u.id) &&
      (!userQuery.trim() ||
        u.email.toLowerCase().includes(userQuery.trim().toLowerCase()) ||
        (u.name ?? "").toLowerCase().includes(userQuery.trim().toLowerCase())),
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={channelData ? `Anggota & Undangan - #${channelData.name}` : "Channel"}
      maxWidthClass="max-w-2xl"
    >
      {loading && !channelData ? (
        <p className="py-6 text-center text-sm text-neutral-600 dark:text-neutral-400">
          Memuat anggota...
        </p>
      ) : (
        <div className="space-y-5">
          {canManage && (
            <div className="flex gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setModalTab("members")}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors ${
                  modalTab === "members"
                    ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
                }`}
              >
                <FiUsers size={13} />
                <span>Anggota &amp; Undangan</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab("settings")}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors ${
                  modalTab === "settings"
                    ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
                }`}
              >
                <FiSettings size={13} />
                <span>Edit &amp; Hapus Channel</span>
              </button>
            </div>
          )}

          {statusMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400">
              {error}
            </div>
          )}

          {modalTab === "settings" && canManage && channelData ? (
            <div className="space-y-5">
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <div>
                  <label htmlFor="edit-ch-name" className="mb-1.5 block text-sm font-medium">
                    Nama Channel
                  </label>
                  <input
                    id="edit-ch-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={64}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
                  />
                </div>

                <div>
                  <label htmlFor="edit-ch-desc" className="mb-1.5 block text-sm font-medium">
                    Deskripsi Channel
                  </label>
                  <textarea
                    id="edit-ch-desc"
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Tambahkan catatan atau topik channel..."
                    className="w-full rounded-lg border border-neutral-300 bg-white p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-neutral-200 p-3 text-xs dark:border-neutral-800">
                  <input
                    type="checkbox"
                    checked={editAllowMemberPost}
                    onChange={(e) => setEditAllowMemberPost(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>
                    Izinkan semua anggota mengirim pesan &amp; file (bila dimatikan, hanya Pemilik &amp; Admin yang bisa mengirim)
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || editName.trim().length < 2}
                  className="min-h-[42px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {busy ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </form>

              <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/70 p-4 dark:border-red-900/50 dark:bg-red-950/20">
                <div>
                  <h3 className="text-sm font-semibold text-red-800 dark:text-red-300">
                    Hapus Channel Permanen
                  </h3>
                  <p className="mt-1 text-xs text-red-700/90 dark:text-red-300/80">
                    Menghapus channel ini akan menghapus seluruh pesan dan riwayat channel bagi semua anggota. File yang sudah disimpan ke Drive pribadi anggota tetap aman.
                  </p>
                </div>

                {!confirmDeleteChannel ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDeleteChannel(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    <FiTrash2 size={14} />
                    <span>Hapus Channel</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteChannel()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-700 px-3.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      <FiTrash2 size={14} />
                      <span>Ya, Hapus Channel Permanen</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteChannel(false)}
                      className="min-h-[38px] rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    >
                      Batal
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {canManage && channelData && (
            <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900/70">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <FiUserPlus size={15} className="text-blue-600 dark:text-blue-400" />
                  <span>Undang User ke Channel</span>
                </h3>
                <button
                  type="button"
                  disabled={busy}
                  onClick={rotateInviteCode}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-neutral-600 hover:bg-neutral-200/70 dark:text-neutral-400 dark:hover:bg-neutral-800"
                >
                  <FiRefreshCw size={12} />
                  <span>Reset Link</span>
                </button>
              </div>

              {/* Shareable Channel Invite Link */}
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-neutral-200 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#18181b]">
                  {joinUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void copyToClipboardWithToast(
                      joinUrl,
                      "Link undangan channel disalin.",
                    ).then((copied) => {
                      if (copied) {
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1800);
                      }
                    });
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {copiedLink ? <FiCheck size={14} /> : <FiCopy size={14} />}
                  <span>{copiedLink ? "Disalin" : "Salin Link"}</span>
                </button>
              </div>

              {/* Invite by Email */}
              <form onSubmit={inviteByEmail} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Undang user via email (mis. rekan@gmail.com)"
                  className="min-h-[40px] flex-1 rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#18181b]"
                />
                <button
                  type="submit"
                  disabled={busy || !emailInput.trim()}
                  className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-4 text-xs font-medium hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-700 dark:bg-[#28292c] dark:hover:bg-neutral-700"
                >
                  Undang Email
                </button>
              </form>

              {/* Existing CloudODev users quick add */}
              {lookupUsers.length > 0 && (
                <div className="space-y-2 pt-1">
                  <input
                    type="search"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Cari anggota CloudODev untuk ditambahkan..."
                    className="min-h-[38px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#18181b]"
                  />
                  {availableUsers.length > 0 && (
                    <div className="max-h-36 divide-y divide-neutral-200 overflow-y-auto rounded-lg border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
                      {availableUsers.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                              {u.name || u.email}
                            </p>
                            <p className="truncate text-[11px] text-neutral-500">
                              {u.email}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void inviteByUserId(u.id)}
                            className="shrink-0 rounded-lg bg-blue-50 px-3 py-1.5 font-medium text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                          >
                            + Tambah
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {invites.filter((i) => i.invited_email && i.used_count < i.max_uses).length > 0 && (
                <div className="pt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  <span className="font-medium">Menunggu bergabung: </span>
                  {invites
                    .filter((i) => i.invited_email && i.used_count < i.max_uses)
                    .map((i) => i.invited_email)
                    .join(", ")}
                </div>
              )}
            </div>
          )}

          {/* Member list */}
          <div>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <FiUsers size={15} />
              <span>Daftar Anggota ({members.length})</span>
            </h3>
            <div className="max-h-56 divide-y divide-neutral-200 overflow-y-auto rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {members.map((m) => {
                const isSelf = m.user_id === currentUserId;
                const roleLabel =
                  m.role === "owner"
                    ? "Pemilik"
                    : m.role === "admin"
                      ? "Admin"
                      : "Anggota";
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                        {m.user?.name || m.user?.email || m.user_id}{" "}
                        {isSelf && (
                          <span className="text-xs font-normal text-neutral-500">
                            (Anda)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-neutral-500">
                        {m.user?.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                      <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                        {roleLabel}
                      </span>
                      {canPromoteRoles && m.role !== "owner" && !isSelf && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void toggleMemberRole(
                              m.user_id,
                              m.role === "admin" ? "member" : "admin",
                            )
                          }
                          title={
                            m.role === "admin"
                              ? "Turunkan jadi anggota biasa"
                              : "Jadikan Admin Channel"
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-900/60 dark:text-blue-300 dark:hover:bg-blue-950/40"
                        >
                          <FiShield size={11} />
                          <span>{m.role === "admin" ? "Turunkan" : "Jadikan Admin"}</span>
                        </button>
                      )}
                      {m.role !== "owner" && (isSelf || canManage) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeMember(m.user_id)}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          {isSelf ? "Keluar" : "Keluarkan"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
