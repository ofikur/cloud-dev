import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { recordAutoModerationAlert, scanContentRisk } from "@/lib/moderation";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { uploadId?: string };
  const uploadId = body.uploadId?.trim();
  if (!uploadId) {
    return NextResponse.json({ message: "uploadId is required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: session, error: sessError } = await supabase
    .from("cloud_upload_sessions")
    .select("*")
    .eq("id", uploadId)
    .eq("user_id", auth.user.id)
    .maybeSingle<{
      id: string;
      user_id: string;
      folder_id: string | null;
      target_file_id: string | null;
      filename: string;
      mime_type: string;
      media_kind: "photo" | "video" | "audio" | "document" | "other";
      total_size: number;
      sha256_hash: string;
      chunk_size: number;
      total_chunks: number;
      encrypted_dek: string;
      thumbnail_path: string | null;
      taken_at: string | null;
      exif_meta: Record<string, unknown> | null;
      client_risk_score: number;
      is_sensitive_flagged: boolean;
      status: string;
    }>();

  if (sessError || !session) {
    return NextResponse.json(
      { message: "Upload session not found." },
      { status: 404 },
    );
  }

  if (session.status !== "pending") {
    return NextResponse.json(
      { message: `Upload session already ${session.status}.` },
      { status: 409 },
    );
  }

  const { data: uploadedChunks, error: chunksErr } = await supabase
    .from("cloud_upload_chunks")
    .select("*")
    .eq("upload_id", uploadId)
    .order("chunk_index", { ascending: true })
    .returns<
      Array<{
        chunk_index: number;
        channel_index: number;
        bot_index: number;
        telegram_message_id: number;
        telegram_file_id: string;
        telegram_file_unique_id: string;
        iv_base64: string;
        plain_size: number;
        encrypted_size: number;
      }>
    >();

  if (chunksErr || !uploadedChunks) {
    return NextResponse.json(
      { message: chunksErr?.message ?? "Failed to verify chunks" },
      { status: 500 },
    );
  }

  if (uploadedChunks.length !== session.total_chunks) {
    return NextResponse.json(
      {
        message: `Incomplete chunks (${uploadedChunks.length}/${session.total_chunks})`,
      },
      { status: 400 },
    );
  }

  for (let i = 0; i < session.total_chunks; i++) {
    if (uploadedChunks[i]?.chunk_index !== i) {
      return NextResponse.json(
        { message: `Missing chunk index ${i}` },
        { status: 400 },
      );
    }
  }

  const { data: storageObj, error: objErr } = await supabase
    .from("cloud_storage_objects")
    .insert({
      owner_id: auth.user.id,
      sha256_hash: session.sha256_hash,
      original_size: session.total_size,
      chunk_size: session.chunk_size,
      total_chunks: session.total_chunks,
      encrypted_dek: session.encrypted_dek,
      thumbnail_path: session.thumbnail_path,
      ref_count: 1,
    })
    .select("id")
    .single<{ id: string }>();

  if (objErr || !storageObj) {
    return NextResponse.json(
      { message: objErr?.message ?? "Failed to save storage object" },
      { status: 500 },
    );
  }

  const { error: chunkInsertErr } = await supabase
    .from("cloud_storage_chunks")
    .insert(
      uploadedChunks.map((ch) => ({
        storage_object_id: storageObj.id,
        chunk_index: ch.chunk_index,
        channel_index: ch.channel_index,
        bot_index: ch.bot_index,
        telegram_message_id: ch.telegram_message_id,
        telegram_file_id: ch.telegram_file_id,
        telegram_file_unique_id: ch.telegram_file_unique_id,
        iv_base64: ch.iv_base64,
        plain_size: ch.plain_size,
        encrypted_size: ch.encrypted_size,
      })),
    );

  if (chunkInsertErr) {
    return NextResponse.json(
      { message: chunkInsertErr.message },
      { status: 500 },
    );
  }

  const riskCheck = scanContentRisk({
    filename: session.filename,
    mimeType: session.mime_type,
    clientRiskScore: Number(session.client_risk_score || 0),
    context: "upload",
  });
  const isSensitive = Boolean(session.is_sensitive_flagged || riskCheck.autoSensitive);

  let finalFileId = session.target_file_id;
  let sizeDelta = Number(session.total_size);

  if (finalFileId) {
    const { data: existingFile } = await supabase
      .from("cloud_files")
      .select("id, size_bytes")
      .eq("id", finalFileId)
      .eq("user_id", auth.user.id)
      .maybeSingle<{ id: string; size_bytes: number }>();

    if (!existingFile) {
      finalFileId = null;
    } else {
      const { data: maxVer } = await supabase
        .from("cloud_file_versions")
        .select("version_number")
        .eq("file_id", finalFileId)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle<{ version_number: number }>();

      const nextVersion = (maxVer?.version_number ?? 0) + 1;
      const { data: version } = await supabase
        .from("cloud_file_versions")
        .insert({
          file_id: finalFileId,
          storage_object_id: storageObj.id,
          version_number: nextVersion,
          size_bytes: session.total_size,
          exif_meta: session.exif_meta,
          taken_at: session.taken_at,
        })
        .select("id")
        .single<{ id: string }>();

      if (version) {
        await supabase
          .from("cloud_files")
          .update({
            current_version_id: version.id,
            size_bytes: session.total_size,
            mime_type: session.mime_type,
            thumbnail_path: session.thumbnail_path,
            is_sensitive: isSensitive,
            updated_at: new Date().toISOString(),
          })
          .eq("id", finalFileId);
      }
      sizeDelta = Number(session.total_size) - Number(existingFile.size_bytes);
    }
  }

  if (!finalFileId) {
    const { data: createdFile, error: fileErr } = await supabase
      .from("cloud_files")
      .insert({
        user_id: auth.user.id,
        folder_id: session.folder_id,
        name: session.filename,
        mime_type: session.mime_type,
        media_kind: session.media_kind,
        size_bytes: session.total_size,
        thumbnail_path: session.thumbnail_path,
        is_sensitive: isSensitive,
        taken_at: session.taken_at,
        exif_meta: session.exif_meta,
      })
      .select("id")
      .single<{ id: string }>();

    if (fileErr || !createdFile) {
      return NextResponse.json(
        { message: fileErr?.message ?? "Failed to create file record" },
        { status: 500 },
      );
    }

    finalFileId = createdFile.id;

    const { data: version } = await supabase
      .from("cloud_file_versions")
      .insert({
        file_id: finalFileId,
        storage_object_id: storageObj.id,
        version_number: 1,
        size_bytes: session.total_size,
        exif_meta: session.exif_meta,
        taken_at: session.taken_at,
      })
      .select("id")
      .single<{ id: string }>();

    if (version) {
      await supabase
        .from("cloud_files")
        .update({ current_version_id: version.id })
        .eq("id", finalFileId);
    }
  }

  if (sizeDelta !== 0) {
    await supabase.rpc("cloud_adjust_used_bytes", {
      target_user_id: auth.user.id,
      delta: sizeDelta,
    });
  }

  await supabase
    .from("cloud_upload_sessions")
    .update({ status: "completed" })
    .eq("id", session.id);

  if (isSensitive || riskCheck.flagged) {
    void recordAutoModerationAlert({
      targetType: "upload_file",
      targetId: finalFileId,
      reportedUserId: auth.user.id,
      reportedUserEmail: auth.user.email,
      category: riskCheck.flagged ? riskCheck.category : "nsfw",
      reasons:
        riskCheck.reasons.length > 0
          ? riskCheck.reasons
          : ["Deteksi AI Moderation / pratinjau gambar berisiko"],
      fileName: session.filename,
    });
  }

  const { data: file } = await supabase
    .from("cloud_files")
    .select("*")
    .eq("id", finalFileId)
    .single();

  return NextResponse.json({ ok: true, file }, { status: 201 });
}
