interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
  parameters?: {
    retry_after?: number;
  };
}

interface TelegramDocumentResult {
  message_id: number;
  document?: {
    file_id: string;
    file_unique_id: string;
    file_size?: number;
  };
}

interface TelegramFileResult {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
}

const FILE_PATH_CACHE_TTL_SECONDS = 45 * 60;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendEncryptedChunkToTelegram(params: {
  botToken: string;
  channelId: string;
  filename: string;
  encryptedBytes: Uint8Array;
}): Promise<{
  telegramMessageId: number;
  telegramFileId: string;
  telegramFileUniqueId: string;
}> {
  const endpoint = `https://api.telegram.org/bot${params.botToken}/sendDocument`;

  for (let attempt = 0; attempt < 3; attempt++) {
    const form = new FormData();
    form.append("chat_id", params.channelId);
    form.append("disable_notification", "true");
    const blobCopy = new Uint8Array(params.encryptedBytes.byteLength);
    blobCopy.set(params.encryptedBytes);
    form.append(
      "document",
      new Blob([blobCopy.buffer], { type: "application/octet-stream" }),
      params.filename,
    );

    const res = await fetch(endpoint, { method: "POST", body: form });
    const data = (await res.json()) as TelegramApiResponse<TelegramDocumentResult>;

    if (res.ok && data.ok && data.result?.document) {
      return {
        telegramMessageId: data.result.message_id,
        telegramFileId: data.result.document.file_id,
        telegramFileUniqueId: data.result.document.file_unique_id,
      };
    }

    const retryAfter = data.parameters?.retry_after;
    if (res.status === 429 && typeof retryAfter === "number" && retryAfter <= 15 && attempt < 2) {
      await sleep((retryAfter + 0.5) * 1000);
      continue;
    }

    throw new Error(
      `Telegram sendDocument failed (${res.status}): ${data.description ?? "unknown error"}`,
    );
  }

  throw new Error("Telegram sendDocument failed after retries.");
}

async function getWorkerCache(): Promise<Cache> {
  const cfCaches = caches as unknown as { default?: Cache };
  if (cfCaches.default) return cfCaches.default;
  return caches.open("tg-path-cache");
}

async function resolveTelegramFilePath(
  botToken: string,
  botIndex: number,
  fileId: string,
  bypassCache = false,
): Promise<string> {
  const cache = await getWorkerCache();
  const cacheKey = new Request(
    `https://tg-path-cache.internal/${botIndex}/${encodeURIComponent(fileId)}`,
  );

  if (!bypassCache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const cachedPath = await cached.text();
      if (cachedPath) return cachedPath;
    }
  }

  const res = await fetch(
    `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
  );
  const data = (await res.json()) as TelegramApiResponse<TelegramFileResult>;

  if (!res.ok || !data.ok || !data.result?.file_path) {
    throw new Error(
      `Telegram getFile failed (${res.status}): ${data.description ?? "missing file_path"}`,
    );
  }

  const filePath = data.result.file_path;
  await cache.put(
    cacheKey,
    new Response(filePath, {
      headers: {
        "Cache-Control": `public, max-age=${FILE_PATH_CACHE_TTL_SECONDS}`,
      },
    }),
  );

  return filePath;
}

export async function downloadEncryptedChunkFromTelegram(params: {
  botToken: string;
  botIndex: number;
  fileId: string;
}): Promise<ArrayBuffer> {
  let filePath = await resolveTelegramFilePath(
    params.botToken,
    params.botIndex,
    params.fileId,
    false,
  );

  let downloadRes = await fetch(
    `https://api.telegram.org/file/bot${params.botToken}/${filePath}`,
  );

  // If the cached Telegram file_path expired early, refresh once via getFile.
  if (downloadRes.status === 404 || downloadRes.status === 401) {
    filePath = await resolveTelegramFilePath(
      params.botToken,
      params.botIndex,
      params.fileId,
      true,
    );
    downloadRes = await fetch(
      `https://api.telegram.org/file/bot${params.botToken}/${filePath}`,
    );
  }

  if (!downloadRes.ok) {
    throw new Error(`Telegram file download failed (${downloadRes.status})`);
  }

  return downloadRes.arrayBuffer();
}

export async function deleteTelegramMessage(params: {
  botToken: string;
  channelId: string;
  messageId: number;
}): Promise<boolean> {
  const res = await fetch(
    `https://api.telegram.org/bot${params.botToken}/deleteMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.channelId,
        message_id: params.messageId,
      }),
    },
  );
  if (!res.ok) return false;
  const data = (await res.json()) as TelegramApiResponse<boolean>;
  return Boolean(data.ok);
}
