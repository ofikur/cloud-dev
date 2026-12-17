import { StorageChunkDescriptor } from "@ofikur-cloud/shared";

import { createDownloadBridgeUrl } from "./bridgeClient";
import { decryptDek } from "./crypto";
import { getSupabaseAdmin } from "./supabaseAdmin";

export async function buildBridgeDownloadUrlForStorageObject(params: {
  storageObjectId: string;
  filename: string;
  mimeType: string;
  inline: boolean;
}): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data: storageObj, error: objError } = await supabase
    .from("cloud_storage_objects")
    .select("id, original_size, chunk_size, encrypted_dek")
    .eq("id", params.storageObjectId)
    .single<{
      id: string;
      original_size: number;
      chunk_size: number;
      encrypted_dek: string;
    }>();

  if (objError || !storageObj) {
    throw new Error("Storage object not found.");
  }

  const { data: chunks, error: chunkError } = await supabase
    .from("cloud_storage_chunks")
    .select(
      "chunk_index, channel_index, bot_index, telegram_file_id, telegram_message_id, iv_base64, plain_size",
    )
    .eq("storage_object_id", params.storageObjectId)
    .order("chunk_index", { ascending: true })
    .returns<
      Array<{
        chunk_index: number;
        channel_index: number;
        bot_index: number;
        telegram_file_id: string;
        telegram_message_id: number;
        iv_base64: string;
        plain_size: number;
      }>
    >();

  if (chunkError || !chunks || chunks.length === 0) {
    throw new Error("No storage chunks found for this file.");
  }

  const dekBase64 = decryptDek(storageObj.encrypted_dek);
  const descriptors: StorageChunkDescriptor[] = chunks.map((ch) => ({
    chunkIndex: ch.chunk_index,
    channelIndex: ch.channel_index,
    botIndex: ch.bot_index,
    telegramFileId: ch.telegram_file_id,
    telegramMessageId: ch.telegram_message_id,
    ivBase64: ch.iv_base64,
    plainSize: ch.plain_size,
  }));

  return createDownloadBridgeUrl({
    filename: params.filename,
    mimeType: params.mimeType,
    originalSize: Number(storageObj.original_size),
    chunkSize: storageObj.chunk_size,
    dekBase64,
    inline: params.inline,
    chunks: descriptors,
  });
}
