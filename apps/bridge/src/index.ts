import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  BridgeDeleteTokenPayload,
  BridgeDownloadTokenPayload,
  BridgeUploadTokenPayload,
  CHUNK_SIZE_BYTES,
  ChunkAckPayload,
  computeChunkSlicePlan,
  isUnsafeInlineFile,
  parseHttpRange,
  signHmacToken,
  verifyHmacToken,
} from "@ofikur-cloud/shared";

import { decryptChunkAesGcm, encryptChunkAesGcm } from "./crypto";
import {
  getAllowedOrigins,
  getTelegramBots,
  getTelegramChannels,
} from "./env";
import {
  deleteTelegramMessage,
  downloadEncryptedChunkFromTelegram,
  sendEncryptedChunkToTelegram,
} from "./telegram";

const app = new Hono<{ Bindings: Env }>();

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      event: "bridge_error",
      method: c.req.method,
      path: c.req.path,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
  return c.json({ message: "Internal bridge error" }, 500);
});

app.use("*", async (c, next) => {
  const allowed = getAllowedOrigins(c.env);
  const middleware = cors({
    origin: (origin) => {
      if (!origin) return allowed[0] ?? "*";
      return allowed.includes(origin) ? origin : "";
    },
    allowMethods: ["GET", "PUT", "POST", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type", "X-Chunk-Index", "Range"],
    exposeHeaders: [
      "Content-Length",
      "Content-Range",
      "Accept-Ranges",
      "Content-Disposition",
    ],
    maxAge: 86400,
  });
  return middleware(c, next);
});

app.get("/health", (c) => {
  return c.json({ ok: true, service: "ofikur-cloud-bridge" });
});

app.put("/upload-chunk", async (c) => {
  const authHeader = c.req.header("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return c.json({ message: "Missing upload token" }, 401);
  }

  const payload = await verifyHmacToken<BridgeUploadTokenPayload>(
    token,
    c.env.BRIDGE_SHARED_SECRET,
  );
  if (!payload || payload.kind !== "upload") {
    return c.json({ message: "Invalid or expired upload token" }, 401);
  }

  const chunkIndexRaw = c.req.header("x-chunk-index");
  const chunkIndex = Number(chunkIndexRaw);
  if (
    !Number.isInteger(chunkIndex) ||
    chunkIndex < 0 ||
    chunkIndex >= payload.totalChunks
  ) {
    return c.json({ message: "Invalid X-Chunk-Index header" }, 400);
  }

  const plainBytes = await c.req.arrayBuffer();
  if (plainBytes.byteLength === 0 || plainBytes.byteLength > payload.chunkSize) {
    return c.json(
      {
        message: `Chunk byte length must be between 1 and ${payload.chunkSize}`,
      },
      400,
    );
  }

  const bots = getTelegramBots(c.env);
  const channels = getTelegramChannels(c.env);
  const botIndex = chunkIndex % bots.length;
  const channelIndex = chunkIndex % channels.length;

  const { encryptedBytes, ivBase64 } = await encryptChunkAesGcm(
    plainBytes,
    payload.dekBase64,
  );

  const tgResult = await sendEncryptedChunkToTelegram({
    botToken: bots[botIndex],
    channelId: channels[channelIndex],
    filename: `${payload.uploadId}_${chunkIndex}.enc`,
    encryptedBytes,
  });

  const ackPayload: ChunkAckPayload = {
    uploadId: payload.uploadId,
    userId: payload.userId,
    chunkIndex,
    channelIndex,
    botIndex,
    telegramMessageId: tgResult.telegramMessageId,
    telegramFileId: tgResult.telegramFileId,
    telegramFileUniqueId: tgResult.telegramFileUniqueId,
    ivBase64,
    plainSize: plainBytes.byteLength,
    encryptedSize: encryptedBytes.byteLength,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  const receipt = await signHmacToken(ackPayload, c.env.BRIDGE_SHARED_SECRET);

  return c.json({
    ok: true,
    chunkIndex,
    receipt,
  });
});

function buildContentDisposition(filename: string, mimeType: string, inline: boolean): string {
  const safeFallback = filename.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, '\\"');
  const encoded = encodeURIComponent(filename);
  const forceAttachment = isUnsafeInlineFile(filename, mimeType);
  const mode = inline && !forceAttachment ? "inline" : "attachment";
  return `${mode}; filename="${safeFallback}"; filename*=UTF-8''${encoded}`;
}

app.get("/file/:token", async (c) => {
  const token = c.req.param("token");
  const payload = await verifyHmacToken<BridgeDownloadTokenPayload>(
    token,
    c.env.BRIDGE_SHARED_SECRET,
  );
  if (!payload || payload.kind !== "download") {
    return c.json({ message: "Invalid or expired download token" }, 401);
  }

  const range = parseHttpRange(
    c.req.header("range") ?? null,
    payload.originalSize,
  );
  if (!range) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${payload.originalSize}`,
      },
    });
  }

  const bots = getTelegramBots(c.env);
  const chunkMap = new Map(payload.chunks.map((ch) => [ch.chunkIndex, ch]));
  const chunkSize = payload.chunkSize || CHUNK_SIZE_BYTES;
  const plan =
    payload.originalSize === 0
      ? []
      : computeChunkSlicePlan(range.start, range.end, chunkSize);

  const responseLength =
    payload.originalSize === 0 ? 0 : range.end - range.start + 1;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const step of plan) {
          const desc = chunkMap.get(step.chunkIndex);
          if (!desc) {
            throw new Error(`Missing chunk descriptor ${step.chunkIndex}`);
          }
          const botToken = bots[desc.botIndex];
          if (!botToken) {
            throw new Error(`Missing bot configuration for index ${desc.botIndex}`);
          }

          const encrypted = await downloadEncryptedChunkFromTelegram({
            botToken,
            botIndex: desc.botIndex,
            fileId: desc.telegramFileId,
          });
          const decrypted = await decryptChunkAesGcm(
            encrypted,
            payload.dekBase64,
            desc.ivBase64,
          );

          const slice = decrypted.subarray(step.sliceStart, step.sliceEnd + 1);
          controller.enqueue(slice);
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  const headers = new Headers({
    "Content-Type": payload.mimeType || "application/octet-stream",
    "Content-Disposition": buildContentDisposition(
      payload.filename,
      payload.mimeType,
      payload.inline,
    ),
    "Content-Length": String(responseLength),
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  });

  if (range.isPartial) {
    headers.set(
      "Content-Range",
      `bytes ${range.start}-${range.end}/${payload.originalSize}`,
    );
  }

  return new Response(stream, {
    status: range.isPartial ? 206 : 200,
    headers,
  });
});

app.post("/delete-messages", async (c) => {
  const authHeader = c.req.header("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return c.json({ message: "Missing delete token" }, 401);
  }

  const payload = await verifyHmacToken<BridgeDeleteTokenPayload>(
    token,
    c.env.BRIDGE_SHARED_SECRET,
  );
  if (!payload || payload.kind !== "delete") {
    return c.json({ message: "Invalid delete token" }, 401);
  }

  const bots = getTelegramBots(c.env);
  const channels = getTelegramChannels(c.env);

  let deleted = 0;
  for (const item of payload.items) {
    const botToken = bots[item.botIndex];
    const channelId = channels[item.channelIndex];
    if (!botToken || !channelId) continue;
    const ok = await deleteTelegramMessage({
      botToken,
      channelId,
      messageId: item.telegramMessageId,
    });
    if (ok) deleted++;
  }

  return c.json({ ok: true, deleted, total: payload.items.length });
});

export default app;
