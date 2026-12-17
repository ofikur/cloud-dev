import {
  BridgeDeleteTokenPayload,
  BridgeDownloadTokenPayload,
  BridgeUploadTokenPayload,
  CHUNK_SIZE_BYTES,
  DOWNLOAD_TOKEN_TTL_SECONDS,
  StorageChunkDescriptor,
  UPLOAD_TOKEN_TTL_SECONDS,
  signHmacToken,
} from "@ofikur-cloud/shared";

export function getBridgeSharedSecret(): string {
  const secret =
    process.env.BRIDGE_SHARED_SECRET?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    "";
  if (!secret) {
    throw new Error("Missing BRIDGE_SHARED_SECRET (or NEXTAUTH_SECRET).");
  }
  return secret;
}

export function getBridgePublicUrl(): string {
  const url =
    process.env.NEXT_PUBLIC_BRIDGE_URL?.trim() ||
    "http://127.0.0.1:8787";
  return url.replace(/\/+$/, "");
}

export function getBridgeInternalUrl(): string {
  const url =
    process.env.BRIDGE_INTERNAL_URL?.trim() ||
    process.env.NEXT_PUBLIC_BRIDGE_URL?.trim() ||
    "http://127.0.0.1:8787";
  return url.replace(/\/+$/, "");
}

export async function signUploadBridgeToken(params: {
  uploadId: string;
  userId: string;
  totalChunks: number;
  chunkSize: number;
  dekBase64: string;
}): Promise<string> {
  const payload: BridgeUploadTokenPayload = {
    kind: "upload",
    uploadId: params.uploadId,
    userId: params.userId,
    totalChunks: params.totalChunks,
    chunkSize: params.chunkSize,
    dekBase64: params.dekBase64,
    exp: Math.floor(Date.now() / 1000) + UPLOAD_TOKEN_TTL_SECONDS,
  };
  return signHmacToken(payload, getBridgeSharedSecret());
}

export async function createDownloadBridgeUrl(params: {
  filename: string;
  mimeType: string;
  originalSize: number;
  chunkSize?: number;
  dekBase64: string;
  inline: boolean;
  chunks: StorageChunkDescriptor[];
}): Promise<string> {
  const payload: BridgeDownloadTokenPayload = {
    kind: "download",
    filename: params.filename,
    mimeType: params.mimeType,
    originalSize: params.originalSize,
    chunkSize: params.chunkSize || CHUNK_SIZE_BYTES,
    dekBase64: params.dekBase64,
    inline: params.inline,
    chunks: params.chunks,
    exp: Math.floor(Date.now() / 1000) + DOWNLOAD_TOKEN_TTL_SECONDS,
  };

  const token = await signHmacToken(payload, getBridgeSharedSecret());
  return `${getBridgePublicUrl()}/file/${token}`;
}

export async function purgeTelegramChunksViaBridge(
  items: Array<{
    channelIndex: number;
    botIndex: number;
    telegramMessageId: number;
  }>,
): Promise<{ deleted: number; total: number }> {
  if (items.length === 0) return { deleted: 0, total: 0 };

  const payload: BridgeDeleteTokenPayload = {
    kind: "delete",
    items,
    exp: Math.floor(Date.now() / 1000) + 120,
  };

  const token = await signHmacToken(payload, getBridgeSharedSecret());
  const res = await fetch(`${getBridgeInternalUrl()}/delete-messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!res.ok) {
    return { deleted: 0, total: items.length };
  }

  const data = (await res.json()) as { deleted?: number; total?: number };
  return {
    deleted: data.deleted ?? 0,
    total: data.total ?? items.length,
  };
}
