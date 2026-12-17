"use client";

import { create } from "zustand";
import { UploadProgressEvent, uploadFileViaWeb } from "./browserUpload";
import { toast } from "./toastStore";
import { useCloudSessionStore } from "./useCloudSession";

export interface UploadQueueItem {
  id: string;
  file: File;
  folderId: string | null;
  status: "queued" | "uploading" | "done" | "error";
  phase?: UploadProgressEvent["phase"];
  uploadedBytes: number;
  totalBytes: number;
  completedChunks: number;
  totalChunks: number;
  errorMessage?: string;
}

interface UploadStoreState {
  items: UploadQueueItem[];
  revision: number;
  enqueueFiles: (files: File[], folderId: string | null) => void;
  retryItem: (id: string) => void;
  clearCompleted: () => void;
}

let activeRunner = false;

export const useUploadStore = create<UploadStoreState>((set, get) => {
  const processNext = async () => {
    if (activeRunner) return;
    activeRunner = true;

    try {
      while (true) {
        const next = get().items.find((item) => item.status === "queued");
        if (!next) break;

        set((state) => ({
          items: state.items.map((item) =>
            item.id === next.id
              ? { ...item, status: "uploading", errorMessage: undefined }
              : item,
          ),
        }));

        try {
          await uploadFileViaWeb(next.file, {
            folderId: next.folderId,
            onProgress: (ev) => {
              set((state) => ({
                items: state.items.map((item) =>
                  item.id === next.id
                    ? {
                        ...item,
                        phase: ev.phase,
                        uploadedBytes: ev.uploadedBytes,
                        totalBytes: ev.totalBytes,
                        completedChunks: ev.completedChunks,
                        totalChunks: ev.totalChunks,
                      }
                    : item,
                ),
              }));
            },
          });

          set((state) => ({
            revision: state.revision + 1,
            items: state.items.map((item) =>
              item.id === next.id
                ? {
                    ...item,
                    status: "done",
                    uploadedBytes: item.totalBytes,
                    completedChunks: item.totalChunks,
                  }
                : item,
            ),
          }));
          toast.success(`"${next.file.name}" berhasil diupload.`);
          void useCloudSessionStore.getState().fetchSession(true);
        } catch (err) {
          const errorMessage =
            err instanceof Error ? err.message : "Upload gagal.";
          set((state) => ({
            items: state.items.map((item) =>
              item.id === next.id
                ? {
                    ...item,
                    status: "error",
                    errorMessage,
                  }
                : item,
            ),
          }));
          toast.error(errorMessage, `Gagal upload "${next.file.name}"`);
        }
      }
    } finally {
      activeRunner = false;
    }
  };

  return {
    items: [],
    revision: 0,
    enqueueFiles: (files, folderId) => {
      const additions: UploadQueueItem[] = files.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        folderId,
        status: "queued",
        uploadedBytes: 0,
        totalBytes: file.size,
        completedChunks: 0,
        totalChunks: 1,
      }));
      set((state) => ({ items: [...additions, ...state.items] }));
      toast.info(
        files.length === 1
          ? `Mengupload "${files[0].name}"...`
          : `Mengupload ${files.length} file...`,
      );
      void processNext();
    },
    retryItem: (id) => {
      set((state) => ({
        items: state.items.map((item) =>
          item.id === id
            ? { ...item, status: "queued", errorMessage: undefined }
            : item,
        ),
      }));
      void processNext();
    },
    clearCompleted: () => {
      set((state) => ({
        items: state.items.filter((item) => item.status !== "done"),
      }));
    },
  };
});
