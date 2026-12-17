"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiBookmark,
  FiCheck,
  FiDownload,
  FiEye,
  FiFile,
  FiFlag,
  FiSend,
  FiTrash2,
} from "react-icons/fi";

import AppShell from "@/components/AppShell";
import PreviewModal, { PreviewTarget } from "@/components/PreviewModal";
import ReportContentModal, { ReportTarget } from "@/components/ReportContentModal";
import SendTransferModal from "@/components/SendTransferModal";
import { uploadFileViaWeb } from "@/lib/browserUpload";
import {
  downloadFromTokenEndpoint,
  mutateWithToast,
} from "@/lib/clientActions";
import { getCachedData, setCachedData } from "@/lib/clientCache";
import { formatBytes, formatDateTime } from "@/lib/format";
import { toast } from "@/lib/toastStore";
import { useCloudSessionStore } from "@/lib/useCloudSession";

interface TransferUserSummary {
  id: string;
  email: string;
  name: string | null;
}

interface TransferItem {
  id: string;
  file_name: string;
  mime_type: string;
  media_kind: string;
  size_bytes: number;
  thumbnail_url?: string | null;
  note: string | null;
  status: "pending" | "saved" | "expired" | "revoked";
  expires_at: string | null;
  created_at: string;
  sender?: TransferUserSummary | null;
  recipient?: TransferUserSummary | null;
}

export default function TransfersPage() {
  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const [box, setBox] = useState<"inbox" | "sent">("inbox");
  const initialTransfers = getCachedData<TransferItem[]>("transfers:inbox");
  const [transfers, setTransfers] = useState<TransferItem[]>(initialTransfers ?? []);
  const [loading, setLoading] = useState(!initialTransfers);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickUploading, setQuickUploading] = useState(false);

  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(null);
  const [sendTarget, setSendTarget] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const loadTransfers = useCallback(async () => {
    const key = `transfers:${box}`;
    const existing = getCachedData<TransferItem[]>(key);
    if (existing) {
      setTransfers(existing);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch(`/api/transfers?box=${box}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? "Gagal memuat daftar kiriman.");
      }
      const list: TransferItem[] = json.transfers ?? [];
      setCachedData(key, list);
      setTransfers(list);
    } catch (err) {
      if (!existing) {
        setError(err instanceof Error ? err.message : "Gagal memuat kiriman.");
      }
    } finally {
      setLoading(false);
    }
  }, [box]);

  useEffect(() => {
    void loadTransfers();
  }, [loadTransfers]);

  const handleSaveToCloud = async (id: string) => {
    setBusyId(id);
    try {
      const targetName = transfers.find((item) => item.id === id)?.file_name;
      const { ok, data } = await mutateWithToast(
        `/api/transfers/${id}/save`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderId: null }),
        },
        targetName
          ? `"${targetName}" disimpan ke Drive Anda.`
          : "File kiriman disimpan ke Drive Anda.",
        "Gagal menyimpan file ke Drive.",
      );
      if (!ok) {
        setError(
          typeof data.message === "string"
            ? data.message
            : "Gagal menyimpan file ke Drive.",
        );
        return;
      }
      await loadTransfers();
      void useCloudSessionStore.getState().fetchSession(true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (id: string) => {
    const targetName = transfers.find((item) => item.id === id)?.file_name;
    await downloadFromTokenEndpoint(
      `/api/transfers/${id}/download-token`,
      targetName ? `Mengunduh "${targetName}"...` : "Mengunduh file kiriman...",
    );
  };

  const handleDismissOrRevoke = async (id: string) => {
    setBusyId(id);
    try {
      const targetName = transfers.find((item) => item.id === id)?.file_name;
      const { ok } = await mutateWithToast(
        `/api/transfers/${id}`,
        { method: "DELETE" },
        targetName
          ? `Kiriman "${targetName}" dihapus/dicabut.`
          : "Kiriman dihapus/dicabut.",
        "Gagal menghapus kiriman.",
      );
      if (ok) {
        await loadTransfers();
        void useCloudSessionStore.getState().fetchSession(true);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickUploadAndSend = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setQuickUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFileViaWeb(file);
      toast.success(`"${uploaded.name}" berhasil diupload. Pilih penerima.`);
      void useCloudSessionStore.getState().fetchSession(true);
      setSendTarget({ id: uploaded.id, name: uploaded.name });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Upload untuk kirim gagal.";
      setError(msg);
      toast.error(msg);
    } finally {
      setQuickUploading(false);
    }
  };

  const statusLabel = (status: TransferItem["status"]) => {
    if (status === "pending") return "Menunggu";
    if (status === "saved") return "Disimpan di Cloud";
    if (status === "revoked") return "Dicabut";
    return "Kedaluwarsa";
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <input
          ref={quickInputRef}
          type="file"
          className="hidden"
          onChange={handleQuickUploadAndSend}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Kirim Antar User
            </h1>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              Kirim atau terima dokumen langsung antar anggota tanpa upload ulang.
            </p>
          </div>
          <button
            type="button"
            disabled={quickUploading}
            onClick={() => quickInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <FiSend size={16} />
            <span>
              {quickUploading ? "Mengunggah File..." : "Upload & Kirim File"}
            </span>
          </button>
        </div>

        {/* Box Tabs */}
        <div
          role="tablist"
          aria-label="Kotak transfer"
          className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#18181b]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={box === "inbox"}
            onClick={() => setBox("inbox")}
            className={`min-h-[40px] rounded-md px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              box === "inbox"
                ? "bg-blue-600 text-white"
                : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            }`}
          >
            Diterima
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={box === "sent"}
            onClick={() => setBox("sent")}
            className={`min-h-[40px] rounded-md px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              box === "sent"
                ? "bg-blue-600 text-white"
                : "text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            }`}
          >
            Terkirim
          </button>
        </div>

        {loading && (
          <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#18181b] dark:text-neutral-400">
            Memuat daftar kiriman...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/60 dark:bg-red-950/40">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">
              {error}
            </p>
            <button
              type="button"
              onClick={loadTransfers}
              className="mt-3 min-h-[44px] rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-[#18181b] dark:text-red-300"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {!loading && !error && transfers.length === 0 && (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-700 dark:bg-[#18181b]">
            <p className="text-sm font-medium">
              {box === "inbox"
                ? "Belum ada file yang dikirim ke akun Anda."
                : "Anda belum mengirim file ke pengguna lain."}
            </p>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
              Klik Upload & Kirim File di atas, atau buka Drive lalu klik ikon
              Kirim pada dokumen yang ingin dibagikan.
            </p>
          </div>
        )}

        {!loading && !error && transfers.length > 0 && (
          <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#18181b]">
            {transfers.map((item) => {
              const peer = box === "inbox" ? item.sender : item.recipient;
              const isInactive =
                item.status === "revoked" || item.status === "expired";

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {item.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.thumbnail_url}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                        <FiFile size={20} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {item.file_name}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                        {box === "inbox" ? "Dari" : "Kepada"}:{" "}
                        <span className="font-medium text-neutral-800 dark:text-neutral-200">
                          {peer?.name || peer?.email || "Pengguna"}
                        </span>{" "}
                        · {formatBytes(item.size_bytes)} ·{" "}
                        {formatDateTime(item.created_at)}
                      </p>
                      {item.note && (
                        <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300">
                          Catatan: {item.note}
                        </p>
                      )}
                      <p className="mt-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        Status: {statusLabel(item.status)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isInactive && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewTarget({
                              id: item.id,
                              name: item.file_name,
                              mime_type: item.mime_type,
                              media_kind: item.media_kind,
                              size_bytes: item.size_bytes,
                              source: "transfer",
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                        >
                          <FiEye size={14} />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(item.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:hover:bg-neutral-800"
                        >
                          <FiDownload size={14} />
                          <span>Download</span>
                        </button>
                      </>
                    )}

                    {box === "inbox" && item.status === "pending" && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleSaveToCloud(item.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <FiBookmark size={14} />
                        <span>Simpan ke Cloud</span>
                      </button>
                    )}

                    {box === "inbox" && item.status === "saved" && (
                      <span className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <FiCheck size={14} />
                        <span>Tersimpan</span>
                      </span>
                    )}

                    {!isInactive && (
                      <>
                        {box === "inbox" && (
                          <button
                            type="button"
                            onClick={() =>
                              setReportTarget({
                                targetType: "transfer",
                                targetId: item.id,
                                label: item.file_name,
                              })
                            }
                            aria-label={`Laporkan ${item.file_name}`}
                            title="Laporkan konten sensitif"
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-neutral-300 text-amber-700 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-amber-400 dark:hover:bg-amber-950/40"
                          >
                            <FiFlag size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleDismissOrRevoke(item.id)}
                          aria-label={
                            box === "sent"
                              ? `Cabut kiriman ${item.file_name}`
                              : `Hapus kiriman ${item.file_name}`
                          }
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-neutral-300 text-red-700 hover:bg-red-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <FiTrash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
      <SendTransferModal
        file={sendTarget}
        onClose={() => setSendTarget(null)}
        onSent={() => {
          setBox("sent");
          void loadTransfers();
        }}
      />
      <ReportContentModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
    </AppShell>
  );
}
