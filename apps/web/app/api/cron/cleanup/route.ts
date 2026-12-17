import { NextResponse } from "next/server";
import { THUMBNAIL_BUCKET_NAME, TRASH_RETENTION_DAYS } from "@ofikur-cloud/shared";

import { purgeTelegramChunksViaBridge } from "@/lib/bridgeClient";
import { permanentlyDeleteFiles } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

async function handleCleanup(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { message: "CRON_SECRET is not configured" },
      { status: 500 },
    );
  }

  const authHeader = req.headers.get("authorization") ?? "";
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  // 1. Purge abandoned upload sessions and their Telegram messages
  const { data: expiredSessions } = await supabase
    .from("cloud_upload_sessions")
    .select("id, thumbnail_path")
    .eq("status", "pending")
    .lt("expires_at", nowIso)
    .limit(50)
    .returns<Array<{ id: string; thumbnail_path: string | null }>>();

  let cleanedUploads = 0;
  if (expiredSessions && expiredSessions.length > 0) {
    const sessionIds = expiredSessions.map((s) => s.id);
    const { data: orphanChunks } = await supabase
      .from("cloud_upload_chunks")
      .select("channel_index, bot_index, telegram_message_id")
      .in("upload_id", sessionIds)
      .returns<
        Array<{
          channel_index: number;
          bot_index: number;
          telegram_message_id: number;
        }>
      >();

    if (orphanChunks && orphanChunks.length > 0) {
      await purgeTelegramChunksViaBridge(
        orphanChunks.map((c) => ({
          channelIndex: c.channel_index,
          botIndex: c.bot_index,
          telegramMessageId: c.telegram_message_id,
        })),
      ).catch(() => null);
    }

    const orphanThumbs = expiredSessions
      .map((s) => s.thumbnail_path)
      .filter((p): p is string => Boolean(p));

    if (orphanThumbs.length > 0) {
      await supabase.storage
        .from(THUMBNAIL_BUCKET_NAME)
        .remove(orphanThumbs)
        .catch(() => null);
    }

    await supabase
      .from("cloud_upload_sessions")
      .update({ status: "expired" })
      .in("id", sessionIds);

    cleanedUploads = sessionIds.length;
  }

  // 2. Purge files trashed longer than retention window
  const cutoffIso = new Date(
    Date.now() - TRASH_RETENTION_DAYS * 24 * 3600 * 1000,
  ).toISOString();

  const { data: expiredFiles } = await supabase
    .from("cloud_files")
    .select("id")
    .eq("is_trashed", true)
    .lt("trashed_at", cutoffIso)
    .limit(100)
    .returns<Array<{ id: string }>>();

  const purgedFiles = expiredFiles?.length
    ? await permanentlyDeleteFiles(expiredFiles.map((f) => f.id))
    : 0;

  // 3. Remove empty trashed folders past retention
  await supabase
    .from("cloud_folders")
    .delete()
    .eq("is_trashed", true)
    .lt("trashed_at", cutoffIso);

  return NextResponse.json({
    ok: true,
    cleanedUploads,
    purgedFiles,
  });
}

export { handleCleanup as GET, handleCleanup as POST };
