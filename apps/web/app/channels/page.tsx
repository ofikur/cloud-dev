"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FiArrowLeft,
  FiBookmark,
  FiCheck,
  FiDownload,
  FiEdit2,
  FiEye,
  FiEyeOff,
  FiFlag,
  FiFolder,
  FiHash,
  FiMessageSquare,
  FiPaperclip,
  FiPlus,
  FiRefreshCw,
  FiSend,
  FiSettings,
  FiTrash2,
  FiUserPlus,
  FiUsers,
} from "react-icons/fi";
import {
  CloudChannelItem,
  CloudChannelPostItem,
  CloudFileItem,
} from "@ofikur-cloud/shared";

import AppShell from "@/components/AppShell";
import {
  ChannelMembersModal,
  CreateChannelModal,
} from "@/components/ChannelModals";
import DriveFilePickerModal from "@/components/DriveFilePickerModal";
import {
  downloadFromTokenEndpoint,
  mutateWithToast,
} from "@/lib/clientActions";
import { toast } from "@/lib/toastStore";
import { useCloudSessionStore } from "@/lib/useCloudSession";
import FileTypeBadge from "@/components/FileTypeBadge";
import Modal from "@/components/Modal";
import PreviewModal, { PreviewTarget } from "@/components/PreviewModal";
import ReportContentModal, { ReportTarget } from "@/components/ReportContentModal";
import { uploadFileViaWeb } from "@/lib/browserUpload";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { formatBytes, formatDateTime } from "@/lib/format";
import { useCloudSession } from "@/lib/useCloudSession";

function ChannelsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialChannelId = searchParams.get("channelId");
  const openCreateParam = searchParams.get("create") === "1";

  const { user } = useCloudSession();
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  const cachedChannels = getCachedData<CloudChannelItem[]>("channels:list");
  const [channels, setChannels] = useState<CloudChannelItem[]>(cachedChannels ?? []);
  const [loadingChannels, setLoadingChannels] = useState(!cachedChannels);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    initialChannelId ?? cachedChannels?.[0]?.id ?? null,
  );
  const initialPostsCache = selectedChannelId
    ? getCachedData<CloudChannelPostItem[]>(`channels:posts:${selectedChannelId}`)
    : undefined;
  const [posts, setPosts] = useState<CloudChannelPostItem[]>(initialPostsCache ?? []);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [channelView, setChannelView] = useState<"chat" | "files">("chat");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobilePane, setMobilePane] = useState<"list" | "chat">(
    initialChannelId ? "chat" : "list",
  );

  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadState, setUploadState] = useState<{
    name: string;
    percent: number;
  } | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [revealedPostIds, setRevealedPostIds] = useState<string[]>([]);
  const [composerSensitive, setComposerSensitive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(openCreateParam);
  const [membersOpen, setMembersOpen] = useState(false);
  const [membersModalTab, setMembersModalTab] = useState<"members" | "settings">("members");
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostText, setEditingPostText] = useState("");
  const [savingEditPost, setSavingEditPost] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joiningCode, setJoiningCode] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  useEffect(() => {
    if (openCreateParam) {
      setCreateOpen(true);
      router.replace("/channels");
    }
  }, [openCreateParam, router]);

  useEffect(() => {
    if (initialChannelId) {
      setSelectedChannelId(initialChannelId);
      setMobilePane("chat");
    }
  }, [initialChannelId]);

  const loadChannels = useCallback(async () => {
    const existing = getCachedData<CloudChannelItem[]>("channels:list");
    if (existing) {
      setChannels(existing);
      setLoadingChannels(false);
    } else {
      setLoadingChannels(true);
    }
    try {
      const res = await fetch("/api/channels", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal memuat daftar channel.");
      }
      const list: CloudChannelItem[] = json.channels ?? [];
      setCachedData("channels:list", list);
      setChannels(list);
      setSelectedChannelId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      if (!existing) {
        setError(
          err instanceof Error ? err.message : "Gagal memuat channel.",
        );
      }
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  const loadPosts = useCallback(
    async (channelId: string, silent = false) => {
      const postKey = `channels:posts:${channelId}`;
      const existingPosts = getCachedData<CloudChannelPostItem[]>(postKey);
      if (existingPosts && !silent) {
        setPosts(existingPosts);
        setLoadingPosts(false);
      } else if (!silent) {
        setLoadingPosts(true);
      }
      try {
        const res = await fetch(`/api/channels/${channelId}/posts`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (res.ok) {
          const rows: CloudChannelPostItem[] = json.posts ?? [];
          setCachedData(postKey, rows);
          setPosts(rows);
        }
      } finally {
        if (!silent) setLoadingPosts(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    if (!selectedChannelId) {
      setPosts([]);
      return;
    }
    void loadPosts(selectedChannelId);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadPosts(selectedChannelId, true);
      }
    }, 8000);
    return () => clearInterval(interval);
  }, [selectedChannelId, loadPosts]);

  useEffect(() => {
    if (channelView === "chat") {
      bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [posts.length, channelView]);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) ?? null,
    [channels, selectedChannelId],
  );

  const canManageActive = Boolean(
    activeChannel &&
      (activeChannel.my_role === "owner" ||
        activeChannel.my_role === "admin" ||
        user?.role === "admin"),
  );

  const canPost = activeChannel
    ? activeChannel.allow_member_post || canManageActive
    : false;

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base =
      channelView === "files"
        ? posts.filter((p) => Boolean(p.storage_object_id))
        : posts;

    if (!q) return base;
    return base.filter(
      (p) =>
        (p.file_name ?? "").toLowerCase().includes(q) ||
        (p.message ?? "").toLowerCase().includes(q) ||
        (p.sender?.name ?? p.sender?.email ?? "").toLowerCase().includes(q),
    );
  }, [channelView, posts, searchQuery]);

  const filePostsCount = useMemo(
    () => posts.filter((p) => Boolean(p.storage_object_id)).length,
    [posts],
  );

  const postToChannel = async (payload: {
    message?: string;
    fileId?: string;
    isSensitive?: boolean;
  }) => {
    if (!activeChannel) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/channels/${activeChannel.id}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          isSensitive: payload.isSensitive ?? composerSensitive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.post) {
        throw new Error(json.message ?? "Gagal mengirim ke channel.");
      }
      setPosts((prev) => [...prev, json.post]);
      setMessageText("");
      setComposerSensitive(false);
      toast.success(
        payload.fileId
          ? "File berhasil dikirim ke channel."
          : "Pesan terkirim ke channel.",
      );
      void loadChannels();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengirim.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  const handleSendTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || sending || !canPost) return;
    await postToChannel({ message: messageText.trim() });
  };

  const uploadAndSendFiles = async (fileList: File[]) => {
    if (!activeChannel || !canPost || fileList.length === 0) return;
    setError(null);

    for (const file of fileList) {
      setUploadState({ name: file.name, percent: 5 });
      try {
        const uploaded = await uploadFileViaWeb(file, {
          onProgress: (ev) => {
            const pct =
              ev.totalBytes > 0
                ? Math.min(99, Math.round((ev.uploadedBytes / ev.totalBytes) * 100))
                : 50;
            setUploadState({ name: file.name, percent: pct });
          },
        });
        await postToChannel({
          fileId: uploaded.id,
          message: messageText.trim() || undefined,
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Gagal mengunggah ${file.name}.`,
        );
      } finally {
        setUploadState(null);
      }
    }
  };

  const handlePickExistingFile = async (file: CloudFileItem) => {
    await postToChannel({
      fileId: file.id,
      message: messageText.trim() || undefined,
    });
  };

  const handleDownloadPost = async (postId: string) => {
    if (!activeChannel) return;
    await downloadFromTokenEndpoint(
      `/api/channels/${activeChannel.id}/posts/${postId}/download-token`,
      "Mengunduh file channel...",
    );
  };

  const handleSaveToDrive = async (postId: string) => {
    if (!activeChannel) return;
    const { ok, data } = await mutateWithToast(
      `/api/channels/${activeChannel.id}/posts/${postId}/save`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: null }),
      },
      "File channel disimpan ke Drive Anda.",
      "Gagal menyimpan file ke Drive.",
    );
    if (ok) {
      setSavedPostIds((prev) =>
        prev.includes(postId) ? prev : [...prev, postId],
      );
      void useCloudSessionStore.getState().fetchSession(true);
    } else if (typeof data.message === "string") {
      setError(data.message);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!activeChannel) return;
    const { ok } = await mutateWithToast(
      `/api/channels/${activeChannel.id}/posts/${postId}`,
      { method: "DELETE" },
      "Kiriman channel dihapus.",
      "Gagal menghapus kiriman.",
    );
    if (ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    }
  };

  const handleTogglePostSensitive = async (
    postId: string,
    nextSensitive: boolean,
  ) => {
    if (!activeChannel) return;
    const { ok } = await mutateWithToast(
      `/api/channels/${activeChannel.id}/posts/${postId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSensitive: nextSensitive }),
      },
      nextSensitive
        ? "Blur konten sensitif diaktifkan."
        : "Blur konten sensitif dilepas.",
      "Gagal memperbarui status blur.",
    );
    if (ok) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, is_sensitive: nextSensitive } : p,
        ),
      );
    }
  };

  const handleSaveEditPost = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!activeChannel) return;
    setSavingEditPost(true);
    try {
      const { ok, data } = await mutateWithToast(
        `/api/channels/${activeChannel.id}/posts/${postId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: editingPostText.trim() || null }),
        },
        "Pesan channel diperbarui.",
        "Gagal mengedit pesan channel.",
      );
      if (ok && data.post) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? (data.post as CloudChannelPostItem) : p,
          ),
        );
        setEditingPostId(null);
        setEditingPostText("");
      }
    } finally {
      setSavingEditPost(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode
      .trim()
      .replace(/^https?:\/\/[^/]+\/channels\/join\//i, "");
    if (!cleaned) return;
    setJoiningCode(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/channels/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleaned }),
      });
      const json = await res.json();
      if (!res.ok || !json.channel) {
        throw new Error(json.message ?? "Kode channel tidak ditemukan.");
      }
      setJoinCode("");
      setJoinOpen(false);
      toast.success(`Berhasil bergabung ke #${json.channel.name}.`);
      await loadChannels();
      setSelectedChannelId(json.channel.id);
      setMobilePane("chat");
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : "Gagal bergabung ke channel.",
      );
    } finally {
      setJoiningCode(false);
    }
  };

  return (
    <AppShell
      noPadding
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari pesan atau file di channel aktif"
    >
      <div className="flex min-h-[calc(100vh-120px)] flex-1 flex-col lg:min-h-[calc(100vh-88px)] lg:flex-row">
        {/* Left Channel List Column */}
        <section
          aria-label="Daftar channel"
          className={`flex w-full shrink-0 flex-col border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#131314] lg:w-72 xl:w-80 lg:border-b-0 lg:border-r ${
            mobilePane === "chat" && activeChannel ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3.5 dark:border-neutral-800">
            <div>
              <h1 className="text-base font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                Channel Publik
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Kirim file layaknya chat
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setJoinOpen(true)}
                title="Gabung pakai kode undangan"
                className="inline-flex min-h-[36px] items-center rounded-full border border-neutral-300 px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                Gabung
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                aria-label="Buat channel baru"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <FiPlus size={17} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {loadingChannels ? (
              <p className="p-4 text-center text-xs text-neutral-500">
                Memuat channel...
              </p>
            ) : channels.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 p-4 text-center dark:border-neutral-700">
                <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                  Belum ada channel
                </p>
                <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                  Buat channel pertama dan undang user untuk mulai berbagi file.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <FiPlus size={14} />
                  <span>Buat Channel</span>
                </button>
              </div>
            ) : (
              channels.map((ch) => {
                const selected = ch.id === selectedChannelId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setSelectedChannelId(ch.id);
                      setMobilePane("chat");
                    }}
                    className={`flex min-h-[56px] w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      selected
                        ? "bg-[#c2e7ff]/70 text-[#001d35] dark:bg-[#004a77]/60 dark:text-[#c2e7ff]"
                        : "hover:bg-neutral-100 dark:hover:bg-neutral-800/70"
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          selected
                            ? "bg-blue-600 text-white"
                            : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                        }`}
                      >
                        <FiHash size={15} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {ch.name}
                        </p>
                        <p className="truncate text-xs opacity-75">
                          {ch.member_count} anggota · {ch.post_count} kiriman
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Active Channel Stream */}
        <section
          aria-label="Ruang chat file channel"
          className={`relative flex min-w-0 flex-1 flex-col ${
            mobilePane === "list" && channels.length > 0 ? "hidden lg:flex" : "flex"
          }`}
          onDragOver={(e) => {
            if (!activeChannel || !canPost) return;
            e.preventDefault();
            setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingOver(false);
            if (!activeChannel || !canPost) return;
            const dropped = Array.from(e.dataTransfer.files ?? []);
            if (dropped.length > 0) {
              void uploadAndSendFiles(dropped);
            }
          }}
        >
          {draggingOver && activeChannel && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-blue-600/15 backdrop-blur-[1px]">
              <div className="rounded-2xl border-2 border-dashed border-blue-600 bg-white px-6 py-5 text-center shadow-lg dark:bg-[#28292c]">
                <p className="text-sm font-semibold">
                  Lepaskan file untuk dikirim ke #{activeChannel.name}
                </p>
              </div>
            </div>
          )}

          {!activeChannel ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <FiMessageSquare size={26} />
              </div>
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                Channel File CloudODev
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-neutral-600 dark:text-neutral-400">
                Buat channel terlebih dahulu dan undang user agar semua anggota dapat saling kirim dokumen, foto lossless, dan chat di satu aliran channel.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-blue-600 px-5 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <FiPlus size={16} />
                  <span>Buat Channel Pertama</span>
                </button>
                <button
                  type="button"
                  onClick={() => setJoinOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-neutral-300 bg-white px-5 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#28292c] dark:hover:bg-neutral-800"
                >
                  <span>Gabung via Kode</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Active Channel Top Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800 sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobilePane("list")}
                    aria-label="Kembali ke daftar channel"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-neutral-100 lg:hidden dark:hover:bg-neutral-800"
                  >
                    <FiArrowLeft size={18} />
                  </button>
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-1.5 truncate text-base font-semibold text-neutral-900 dark:text-neutral-100">
                      <FiHash size={16} className="shrink-0 text-blue-600 dark:text-blue-400" />
                      <span className="truncate">{activeChannel.name}</span>
                    </h2>
                    {activeChannel.description && (
                      <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                        {activeChannel.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex overflow-hidden rounded-full border border-neutral-300 dark:border-neutral-700">
                    <button
                      type="button"
                      onClick={() => setChannelView("chat")}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 text-xs font-medium ${
                        channelView === "chat"
                          ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                          : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      }`}
                    >
                      <FiMessageSquare size={13} />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setChannelView("files")}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 border-l border-neutral-300 px-3 text-xs font-medium dark:border-neutral-700 ${
                        channelView === "files"
                          ? "bg-[#c2e7ff] text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]"
                          : "hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      }`}
                    >
                      <FiFolder size={13} />
                      <span>File ({filePostsCount})</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMembersModalTab("members");
                      setMembersOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-blue-50 px-3 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    {activeChannel.my_role === "member" && !canManageActive ? (
                      <FiUsers size={14} />
                    ) : (
                      <FiUserPlus size={14} />
                    )}
                    <span>
                      {activeChannel.my_role === "member" && !canManageActive
                        ? `${activeChannel.member_count} Anggota`
                        : `Undang (${activeChannel.member_count})`}
                    </span>
                  </button>

                  {canManageActive && (
                    <button
                      type="button"
                      onClick={() => {
                        setMembersModalTab("settings");
                        setMembersOpen(true);
                      }}
                      title="Edit & Hapus Channel"
                      aria-label="Edit dan hapus channel"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#28292c] dark:text-neutral-200 dark:hover:bg-neutral-700"
                    >
                      <FiSettings size={14} />
                      <span className="hidden sm:inline">Edit &amp; Hapus</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void loadPosts(activeChannel.id)}
                    aria-label="Muat ulang pesan channel"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                  >
                    <FiRefreshCw size={15} />
                  </button>
                </div>
              </div>

              {/* Prompt banner if only creator is in the channel */}
              {activeChannel.member_count < 2 &&
                activeChannel.my_role !== "member" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200 sm:px-5">
                    <span>
                      Baru ada Anda di channel ini. Undang user lain agar mereka dapat melihat dan saling mengirim file.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMembersModalTab("members");
                        setMembersOpen(true);
                      }}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-amber-600 px-3 text-xs font-medium text-white hover:bg-amber-700"
                    >
                      <FiUserPlus size={12} />
                      <span>Undang User</span>
                    </button>
                  </div>
                )}

              {error && (
                <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-400">
                  {error}
                </div>
              )}

              {/* Chat or Files Stream Body */}
              {channelView === "chat" ? (
                <div className="flex-1 overflow-y-auto bg-[#f8fafd]/80 px-4 py-4 dark:bg-[#0e0f10] sm:px-6 space-y-3">
                  {loadingPosts ? (
                    <p className="py-8 text-center text-sm text-neutral-500">
                      Memuat aliran chat...
                    </p>
                  ) : filteredPosts.length === 0 ? (
                    <div className="mx-auto my-10 max-w-md rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-center dark:border-neutral-700 dark:bg-[#18181b]">
                      <p className="text-sm font-medium">
                        {searchQuery.trim()
                          ? "Tidak ada pesan atau file yang cocok."
                          : `Belum ada kiriman di #${activeChannel.name}`}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        Kirim file dari perangkat, pilih dari Drive Saya, atau tulis pesan lewat kotak chat di bawah.
                      </p>
                    </div>
                  ) : (
                    filteredPosts.map((post) => {
                      const isSelf = post.sender_id === user?.id;
                      const canDelete = isSelf || canManageActive;
                      const saved = savedPostIds.includes(post.id);

                      return (
                        <div
                          key={post.id}
                          className={`flex ${isSelf ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-xl rounded-2xl border px-4 py-3 shadow-sm ${
                              isSelf
                                ? "border-blue-200 bg-[#edf2fc] dark:border-blue-900/60 dark:bg-[#1b293d]"
                                : "border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#1e1f20]"
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-4 text-[11px] text-neutral-600 dark:text-neutral-400">
                              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                {isSelf
                                  ? "Anda"
                                  : post.sender?.name || post.sender?.email || "Anggota"}
                              </span>
                              <span>{formatDateTime(post.created_at)}</span>
                            </div>

                            {editingPostId === post.id ? (
                              <form
                                onSubmit={(e) => void handleSaveEditPost(e, post.id)}
                                className="mt-1 space-y-2"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingPostText}
                                  onChange={(e) => setEditingPostText(e.target.value)}
                                  placeholder="Tulis teks atau keterangan..."
                                  className="min-h-[36px] w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPostId(null);
                                      setEditingPostText("");
                                    }}
                                    className="min-h-[30px] rounded-md border border-neutral-300 px-2.5 text-xs hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={
                                      savingEditPost ||
                                      (!editingPostText.trim() && !post.storage_object_id)
                                    }
                                    className="min-h-[30px] rounded-md bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                                  >
                                    {savingEditPost ? "Menyimpan..." : "Simpan"}
                                  </button>
                                </div>
                              </form>
                            ) : (
                              post.message && (
                                <p className="whitespace-pre-wrap break-words text-sm text-neutral-900 dark:text-neutral-100">
                                  {post.message}
                                </p>
                              )
                            )}

                            {post.storage_object_id && post.file_name && (
                              <div
                                className={`${
                                  post.message ? "mt-2.5" : "mt-1"
                                } overflow-hidden rounded-xl border border-neutral-200/90 bg-white/90 dark:border-neutral-700/80 dark:bg-[#131314]`}
                              >
                                {post.thumbnail_url && (
                                  <div className="relative overflow-hidden bg-black/5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewTarget({
                                          id: post.id,
                                          name: post.file_name || "file",
                                          mime_type:
                                            post.mime_type || "application/octet-stream",
                                          media_kind: post.media_kind || "other",
                                          size_bytes: Number(post.size_bytes ?? 0),
                                          source: "channel",
                                          channelId: activeChannel.id,
                                        })
                                      }
                                      className="block w-full overflow-hidden"
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={post.thumbnail_url}
                                        alt={post.file_name}
                                        className={`max-h-64 w-full object-cover transition duration-200 ${
                                          post.is_sensitive &&
                                          !revealedPostIds.includes(post.id)
                                            ? "scale-105 blur-xl brightness-75"
                                            : ""
                                        }`}
                                      />
                                    </button>
                                    {post.is_sensitive &&
                                      !revealedPostIds.includes(post.id) && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 p-3 text-center text-white backdrop-blur-sm">
                                          <FiEyeOff size={22} />
                                          <p className="text-xs font-semibold">
                                            Konten bertanda sensitif
                                          </p>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setRevealedPostIds((prev) => [
                                                ...prev,
                                                post.id,
                                              ])
                                            }
                                            className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-neutral-900 hover:bg-white"
                                          >
                                            Tampilkan
                                          </button>
                                        </div>
                                      )}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-3 p-3">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <FileTypeBadge
                                      name={post.file_name}
                                      mimeType={
                                        post.mime_type || "application/octet-stream"
                                      }
                                      mediaKind={post.media_kind || "other"}
                                      size="md"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                                        {post.file_name}
                                      </p>
                                      <p className="text-xs text-neutral-500">
                                        {formatBytes(Number(post.size_bytes ?? 0))}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewTarget({
                                          id: post.id,
                                          name: post.file_name || "file",
                                          mime_type:
                                            post.mime_type || "application/octet-stream",
                                          media_kind: post.media_kind || "other",
                                          size_bytes: Number(post.size_bytes ?? 0),
                                          source: "channel",
                                          channelId: activeChannel.id,
                                        })
                                      }
                                      title="Pratinjau"
                                      aria-label={`Pratinjau ${post.file_name}`}
                                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                    >
                                      <FiEye size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDownloadPost(post.id)}
                                      title="Download Asli"
                                      aria-label={`Download ${post.file_name}`}
                                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                    >
                                      <FiDownload size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={saved}
                                      onClick={() => void handleSaveToDrive(post.id)}
                                      className={`inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium ${
                                        saved
                                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                          : "bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                                      }`}
                                    >
                                      {saved ? <FiCheck size={13} /> : <FiBookmark size={13} />}
                                      <span>{saved ? "Tersimpan" : "Simpan"}</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2">
                              {post.is_sensitive && (
                                <span className="mr-auto rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  Sensitif
                                </span>
                              )}
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      targetType: "channel_post",
                                      targetId: post.id,
                                      channelId: activeChannel.id,
                                      label:
                                        post.file_name ||
                                        post.message?.slice(0, 60) ||
                                        "Pesan Channel",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-amber-700 hover:underline dark:text-amber-400"
                                >
                                  <FiFlag size={11} />
                                  <span>Laporkan</span>
                                </button>
                              )}
                              {canDelete && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPostId(post.id);
                                      setEditingPostText(post.message ?? "");
                                    }}
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-neutral-500 hover:text-blue-700 dark:hover:text-blue-400"
                                  >
                                    <FiEdit2 size={11} />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleTogglePostSensitive(
                                        post.id,
                                        !post.is_sensitive,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-neutral-500 hover:text-amber-700 dark:hover:text-amber-400"
                                  >
                                    <FiEyeOff size={11} />
                                    <span>
                                      {post.is_sensitive ? "Lepas Sensitif" : "Tandai Sensitif"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeletePost(post.id)}
                                    aria-label="Hapus pesan"
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-neutral-500 hover:text-red-600 dark:hover:text-red-400"
                                  >
                                    <FiTrash2 size={11} />
                                    <span>Hapus</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomAnchorRef} />
                </div>
              ) : (
                /* Channel Shared File Browser Grid View (Zero-Overflow on Mobile) */
                <div className="flex-1 overflow-y-auto p-3.5 sm:p-6">
                  {filteredPosts.length === 0 ? (
                    <p className="py-10 text-center text-sm text-neutral-500">
                      Belum ada file yang dibagikan di channel ini.
                    </p>
                  ) : (
                    <div className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#131314]">
                      <div className="hidden border-b border-neutral-200 px-4 py-2.5 text-xs font-semibold text-neutral-600 dark:border-neutral-800 dark:text-neutral-400 md:grid md:grid-cols-[minmax(0,1fr)_140px_140px_80px_210px] md:items-center md:gap-3">
                        <span>Nama File</span>
                        <span>Pengirim</span>
                        <span>Waktu</span>
                        <span>Ukuran</span>
                        <span className="text-right">Aksi</span>
                      </div>
                      <div className="divide-y divide-neutral-200/80 dark:divide-neutral-800/80">
                        {filteredPosts.map((post) => {
                          const saved = savedPostIds.includes(post.id);
                          const canDeletePost =
                            post.sender_id === user?.id || canManageActive;
                          return (
                            <div
                              key={post.id}
                              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 hover:bg-[#f0f4f9]/70 dark:hover:bg-[#1e1f20] md:grid-cols-[minmax(0,1fr)_140px_140px_80px_210px] md:gap-3 md:px-4"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <FileTypeBadge
                                  name={post.file_name || "file"}
                                  mimeType={
                                    post.mime_type || "application/octet-stream"
                                  }
                                  mediaKind={post.media_kind || "other"}
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium">
                                    {post.file_name}
                                  </p>
                                  <p className="truncate text-xs text-neutral-500">
                                    {post.message ||
                                      `${post.sender?.name || post.sender?.email || ""} · ${formatBytes(Number(post.size_bytes ?? 0))}`}
                                  </p>
                                </div>
                              </div>
                              <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                                {post.sender?.name || post.sender?.email}
                              </span>
                              <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                                {formatDateTime(post.created_at)}
                              </span>
                              <span className="hidden truncate text-xs text-neutral-600 dark:text-neutral-400 md:block">
                                {formatBytes(Number(post.size_bytes ?? 0))}
                              </span>
                              <div className="flex shrink-0 items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewTarget({
                                      id: post.id,
                                      name: post.file_name || "file",
                                      mime_type:
                                        post.mime_type || "application/octet-stream",
                                      media_kind: post.media_kind || "other",
                                      size_bytes: Number(post.size_bytes ?? 0),
                                      source: "channel",
                                      channelId: activeChannel.id,
                                    })
                                  }
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-200/70 dark:hover:bg-neutral-700"
                                  aria-label={`Pratinjau ${post.file_name}`}
                                >
                                  <FiEye size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadPost(post.id)}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-200/70 dark:hover:bg-neutral-700"
                                  aria-label={`Download ${post.file_name}`}
                                >
                                  <FiDownload size={15} />
                                </button>
                                <button
                                  type="button"
                                  disabled={saved}
                                  onClick={() => void handleSaveToDrive(post.id)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-blue-50 px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-60 dark:bg-blue-950/60 dark:text-blue-300"
                                >
                                  {saved ? <FiCheck size={13} /> : <FiBookmark size={13} />}
                                  <span className="hidden sm:inline">
                                    {saved ? "Tersimpan" : "Simpan"}
                                  </span>
                                </button>
                                {canDeletePost && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeletePost(post.id)}
                                    aria-label={`Hapus ${post.file_name}`}
                                    title="Hapus dari channel"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-600 hover:bg-red-50 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                                  >
                                    <FiTrash2 size={14} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Upload Progress Strip */}
              {uploadState && (
                <div className="border-t border-neutral-200 bg-blue-50 px-4 py-2 text-xs text-blue-900 dark:border-neutral-800 dark:bg-blue-950/40 dark:text-blue-200">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="truncate font-medium">
                      Mengunggah & mengirim: {uploadState.name}
                    </span>
                    <span>{uploadState.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-blue-900">
                    <div
                      className="h-full bg-blue-600 transition-all dark:bg-blue-400"
                      style={{ width: `${uploadState.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Chat File Composer */}
              <div className="border-t border-neutral-200 bg-white px-2.5 py-2.5 dark:border-neutral-800 dark:bg-[#131314] sm:px-5 sm:py-3">
                <input
                  ref={chatInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    if (picked.length > 0) {
                      void uploadAndSendFiles(picked);
                    }
                  }}
                />
                {!canPost ? (
                  <p className="py-1.5 text-center text-xs text-neutral-500">
                    Hanya pemilik atau admin channel yang dapat mengirim pesan di channel ini.
                  </p>
                ) : (
                  <form
                    onSubmit={handleSendTextSubmit}
                    className="flex flex-nowrap items-center gap-1.5 sm:gap-2"
                  >
                    <button
                      type="button"
                      disabled={Boolean(uploadState)}
                      onClick={() => chatInputRef.current?.click()}
                      title="Upload file baru & kirim ke channel"
                      aria-label="Upload file baru dan kirim ke channel"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-[#28292c] dark:text-neutral-200 dark:hover:bg-neutral-700 sm:h-auto sm:w-auto sm:min-h-[42px] sm:gap-1.5 sm:px-3.5"
                    >
                      <FiPaperclip size={15} />
                      <span className="hidden sm:inline">Upload File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      title="Lampirkan file dari Drive Saya"
                      aria-label="Lampirkan file dari Drive Saya"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-neutral-300 bg-white text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#28292c] dark:text-neutral-200 dark:hover:bg-neutral-700 sm:h-auto sm:w-auto sm:min-h-[42px] sm:gap-1.5 sm:px-3.5"
                    >
                      <FiFolder size={15} />
                      <span className="hidden sm:inline">Dari Drive</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setComposerSensitive((v) => !v)}
                      title="Tandai kiriman sebagai konten sensitif (blur spoiler)"
                      aria-label="Tandai kiriman sebagai konten sensitif"
                      aria-pressed={composerSensitive}
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors sm:h-auto sm:w-auto sm:min-h-[42px] sm:gap-1.5 sm:px-3 ${
                        composerSensitive
                          ? "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#28292c] dark:text-neutral-300 dark:hover:bg-neutral-700"
                      }`}
                    >
                      <FiEyeOff size={15} />
                      <span className="hidden md:inline">Sensitif</span>
                    </button>

                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder={`Pesan ke #${activeChannel.name}...`}
                      className="h-10 min-w-0 flex-1 rounded-full border border-neutral-300 bg-[#f0f4f9] px-3.5 text-sm text-neutral-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-[#1e1f20] dark:text-neutral-100 sm:min-h-[42px] sm:px-4"
                    />

                    <button
                      type="submit"
                      disabled={sending || !messageText.trim()}
                      aria-label="Kirim pesan"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:h-auto sm:w-auto sm:min-h-[42px] sm:gap-1.5 sm:px-4"
                    >
                      <FiSend size={15} />
                      <span className="hidden sm:inline">Kirim</span>
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create Channel Modal */}
      <CreateChannelModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(ch) => {
          setChannels((prev) => [ch, ...prev]);
          setSelectedChannelId(ch.id);
          setMobilePane("chat");
        }}
      />

      {/* Members, Invite & Channel Settings/Delete Modal */}
      <ChannelMembersModal
        open={membersOpen}
        onClose={() => setMembersOpen(false)}
        channel={activeChannel}
        currentUserId={user?.id ?? ""}
        isGlobalAdmin={user?.role === "admin"}
        initialTab={membersModalTab}
        onUpdated={() => void loadChannels()}
        onDeleted={() => {
          setSelectedChannelId(null);
          void loadChannels();
        }}
      />

      {/* Pick Existing Drive File Modal */}
      <DriveFilePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(file) => void handlePickExistingFile(file)}
      />

      {/* Join Channel by Code Modal */}
      <Modal
        open={joinOpen}
        onClose={() => {
          setJoinOpen(false);
          setJoinError(null);
        }}
        title="Gabung ke Channel Publik"
      >
        <form onSubmit={handleJoinByCode} className="space-y-4">
          <div>
            <label htmlFor="join-code" className="mb-1.5 block text-sm font-medium">
              Kode atau Link Undangan Channel
            </label>
            <input
              id="join-code"
              type="text"
              autoFocus
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Tempel kode atau tautan /channels/join/..."
              className="min-h-[44px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </div>
          {joinError && (
            <p className="text-xs font-medium text-red-700 dark:text-red-400">
              {joinError}
            </p>
          )}
          <button
            type="submit"
            disabled={joiningCode || !joinCode.trim()}
            className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {joiningCode ? "Bergabung..." : "Gabung Channel"}
          </button>
        </form>
      </Modal>

      <PreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
      <ReportContentModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
    </AppShell>
  );
}

export default function ChannelsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-6 text-sm text-neutral-600 dark:text-neutral-400">
          Memuat Channel...
        </div>
      }
    >
      <ChannelsContent />
    </Suspense>
  );
}
