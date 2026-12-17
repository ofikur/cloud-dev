"use client";

import { CHUNK_SIZE_BYTES, UPLOAD_CONCURRENCY } from "@ofikur-cloud/shared";

import { estimateImageSkinExposure } from "./imageSafety";

export interface UploadProgressEvent {
  phase: "hashing" | "thumbnail" | "uploading" | "finalizing";
  uploadedBytes: number;
  totalBytes: number;
  completedChunks: number;
  totalChunks: number;
}

export async function computeFileSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function generateWebpThumbnail(
  file: File,
  maxSide = 400,
): Promise<{ blob: Blob; width: number; height: number; riskScore: number } | null> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
    return null;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return null;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    bitmap.close();

    const riskScore = estimateImageSkinExposure(ctx, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/webp", 0.78),
    );
    if (!blob) return null;

    return { blob, width: originalWidth, height: originalHeight, riskScore };
  } catch {
    return null;
  }
}

export async function uploadFileViaWeb(
  file: File,
  options: {
    folderId?: string | null;
    onProgress?: (event: UploadProgressEvent) => void;
    signal?: AbortSignal;
  } = {},
) {
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE_BYTES));

  options.onProgress?.({
    phase: "hashing",
    uploadedBytes: 0,
    totalBytes: file.size,
    completedChunks: 0,
    totalChunks,
  });

  const sha256Hash = await computeFileSha256Hex(file);

  let thumbnailBlob: Blob | null = null;
  let exifMeta: Record<string, unknown> | null = null;
  let clientRiskScore = 0;

  if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
    options.onProgress?.({
      phase: "thumbnail",
      uploadedBytes: 0,
      totalBytes: file.size,
      completedChunks: 0,
      totalChunks,
    });
    const thumb = await generateWebpThumbnail(file);
    if (thumb) {
      thumbnailBlob = thumb.blob;
      clientRiskScore = thumb.riskScore;
      exifMeta = { width: thumb.width, height: thumb.height };
    }
  }

  const initRes = await fetch("/api/uploads/init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: options.signal,
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      totalSize: file.size,
      sha256Hash,
      folderId: options.folderId ?? null,
      exifMeta,
      clientRiskScore,
      takenAt: file.lastModified ? new Date(file.lastModified).toISOString() : null,
    }),
  });

  const initData = await initRes.json();
  if (!initRes.ok) {
    throw new Error(initData.message ?? "Failed to initialize upload");
  }

  if (initData.deduplicated) {
    options.onProgress?.({
      phase: "finalizing",
      uploadedBytes: file.size,
      totalBytes: file.size,
      completedChunks: totalChunks,
      totalChunks,
    });
    return initData.file;
  }

  if (thumbnailBlob && !initData.hasThumbnail) {
    const thumbForm = new FormData();
    thumbForm.append("uploadId", initData.uploadId);
    thumbForm.append("thumbnail", thumbnailBlob, "thumb.webp");
    await fetch("/api/uploads/thumbnail", {
      method: "POST",
      body: thumbForm,
      signal: options.signal,
    });
  }

  const missingIndices: number[] = initData.missingChunkIndices ?? [];
  const chunkSize: number = initData.chunkSize || CHUNK_SIZE_BYTES;
  let completedChunks = totalChunks - missingIndices.length;
  let uploadedBytes = Math.min(file.size, completedChunks * chunkSize);

  options.onProgress?.({
    phase: "uploading",
    uploadedBytes,
    totalBytes: file.size,
    completedChunks,
    totalChunks,
  });

  let cursor = 0;
  async function worker() {
    while (cursor < missingIndices.length) {
      const idx = missingIndices[cursor++];
      const start = idx * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const slice = file.slice(start, end);

      const bridgeRes = await fetch(initData.bridgeUploadUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${initData.uploadToken}`,
          "X-Chunk-Index": String(idx),
          "Content-Type": "application/octet-stream",
        },
        body: slice,
        signal: options.signal,
      });

      const bridgeJson = await bridgeRes.json();
      if (!bridgeRes.ok || !bridgeJson.receipt) {
        throw new Error(bridgeJson.message ?? `Chunk ${idx} upload failed`);
      }

      const ackRes = await fetch("/api/uploads/chunk-ack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt: bridgeJson.receipt }),
        signal: options.signal,
      });
      if (!ackRes.ok) {
        const ackErr = await ackRes.json().catch(() => ({}));
        throw new Error(ackErr.message ?? `Failed to acknowledge chunk ${idx}`);
      }

      completedChunks++;
      uploadedBytes += slice.size;
      options.onProgress?.({
        phase: "uploading",
        uploadedBytes: Math.min(file.size, uploadedBytes),
        totalBytes: file.size,
        completedChunks,
        totalChunks,
      });
    }
  }

  const poolSize = Math.min(UPLOAD_CONCURRENCY, Math.max(1, missingIndices.length));
  await Promise.all(Array.from({ length: poolSize }, () => worker()));

  options.onProgress?.({
    phase: "finalizing",
    uploadedBytes: file.size,
    totalBytes: file.size,
    completedChunks: totalChunks,
    totalChunks,
  });

  const completeRes = await fetch("/api/uploads/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: options.signal,
    body: JSON.stringify({ uploadId: initData.uploadId }),
  });

  const completeData = await completeRes.json();
  if (!completeRes.ok) {
    throw new Error(completeData.message ?? "Failed to finalize upload");
  }

  return completeData.file;
}
