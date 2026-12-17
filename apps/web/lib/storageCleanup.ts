import { THUMBNAIL_BUCKET_NAME } from "@ofikur-cloud/shared";

import { purgeTelegramChunksViaBridge } from "./bridgeClient";
import { getSupabaseAdmin } from "./supabaseAdmin";

/**
 * Decrements `ref_count` for a physical storage object and purges both
 * Telegram chunks and the stored thumbnail when no references remain.
 */
export async function decrementStorageRefAndPurgeIfZero(
  storageObjectId: string,
): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: newRef, error: rpcError } = await supabase.rpc(
    "cloud_adjust_storage_ref",
    {
      target_object_id: storageObjectId,
      delta: -1,
    },
  );

  if (rpcError || typeof newRef !== "number" || newRef > 0) {
    return;
  }

  const { data: obj } = await supabase
    .from("cloud_storage_objects")
    .select("id, thumbnail_path")
    .eq("id", storageObjectId)
    .maybeSingle<{ id: string; thumbnail_path: string | null }>();

  const { data: chunks } = await supabase
    .from("cloud_storage_chunks")
    .select("channel_index, bot_index, telegram_message_id")
    .eq("storage_object_id", storageObjectId)
    .returns<
      Array<{
        channel_index: number;
        bot_index: number;
        telegram_message_id: number;
      }>
    >();

  if (chunks && chunks.length > 0) {
    await purgeTelegramChunksViaBridge(
      chunks.map((c) => ({
        channelIndex: c.channel_index,
        botIndex: c.bot_index,
        telegramMessageId: c.telegram_message_id,
      })),
    ).catch(() => null);
  }

  if (obj?.thumbnail_path) {
    await supabase.storage
      .from(THUMBNAIL_BUCKET_NAME)
      .remove([obj.thumbnail_path])
      .catch(() => null);
  }

  await supabase.from("cloud_storage_objects").delete().eq("id", storageObjectId);
}

/**
 * Permanently deletes a list of logical files, updates each owner's `used_bytes`,
 * and garbage-collects unreferenced Telegram storage objects.
 */
export async function permanentlyDeleteFiles(fileIds: string[]): Promise<number> {
  if (fileIds.length === 0) return 0;

  const supabase = getSupabaseAdmin();
  const { data: files } = await supabase
    .from("cloud_files")
    .select("id, user_id, size_bytes")
    .in("id", fileIds)
    .returns<Array<{ id: string; user_id: string; size_bytes: number }>>();

  if (!files || files.length === 0) return 0;

  const { data: versions } = await supabase
    .from("cloud_file_versions")
    .select("storage_object_id")
    .in(
      "file_id",
      files.map((f) => f.id),
    )
    .returns<Array<{ storage_object_id: string }>>();

  // Delete logical file rows first (cascades cloud_file_versions & share links)
  const { error: delError } = await supabase
    .from("cloud_files")
    .delete()
    .in(
      "id",
      files.map((f) => f.id),
    );

  if (delError) {
    throw new Error(`Failed to delete files: ${delError.message}`);
  }

  // Reclaim user quota per affected user
  const reclaimedByUser = new Map<string, number>();
  for (const file of files) {
    reclaimedByUser.set(
      file.user_id,
      (reclaimedByUser.get(file.user_id) ?? 0) + Number(file.size_bytes || 0),
    );
  }

  for (const [userId, reclaimed] of reclaimedByUser.entries()) {
    if (reclaimed > 0) {
      await supabase.rpc("cloud_adjust_used_bytes", {
        target_user_id: userId,
        delta: -reclaimed,
      });
    }
  }

  // Decrement storage object refs
  if (versions) {
    for (const version of versions) {
      await decrementStorageRefAndPurgeIfZero(version.storage_object_id);
    }
  }

  return files.length;
}
