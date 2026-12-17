import { NextResponse } from "next/server";
import {
  CHUNK_SIZE_BYTES,
  UPLOAD_SESSION_TTL_HOURS,
  inferMediaKind,
} from "@ofikur-cloud/shared";

import { requireCloudUser } from "@/lib/auth";
import { getBridgePublicUrl, signUploadBridgeToken } from "@/lib/bridgeClient";
import { decryptDek, encryptDek, generateDekBase64 } from "@/lib/crypto";
import {
  isSha256Blocked,
  recordAutoModerationAlert,
  scanContentRisk,
} from "@/lib/moderation";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    filename?: string;
    mimeType?: string;
    totalSize?: number;
    sha256Hash?: string;
    folderId?: string | null;
    targetFileId?: string | null;
    exifMeta?: Record<string, unknown> | null;
    clientRiskScore?: number;
    takenAt?: string | null;
  };

  const filename = body.filename?.trim();
  const mimeType = body.mimeType?.trim() || "application/octet-stream";
  const totalSize = Number(body.totalSize);
  const sha256Hash = body.sha256Hash?.trim().toLowerCase();

  if (!filename || !sha256Hash || !Number.isFinite(totalSize)) {
    return NextResponse.json(
      { message: "Invalid upload initialization payload." },
      { status: 400 },
    );
  }

  if (totalSize <= 0) {
    return NextResponse.json(
      { message: "File kosong (0 byte) tidak didukung." },
      { status: 400 },
    );
  }

  if (Number(auth.user.used_bytes) + totalSize > Number(auth.user.quota_bytes)) {
    return NextResponse.json(
      { message: "Kuota penyimpanan akun Anda tidak mencukupi." },
      { status: 413 },
    );
  }

  const clientRiskScore =
    typeof body.clientRiskScore === "number" && Number.isFinite(body.clientRiskScore)
      ? Math.max(0, Math.min(1, body.clientRiskScore))
      : 0;

  // Reject hashes explicitly blocklisted by administrators before accepting chunks
  const blockedCheck = await isSha256Blocked(sha256Hash);
  if (blockedCheck.blocked) {
    return NextResponse.json(
      {
        message: blockedCheck.reason
          ? `Upload ditolak: ${blockedCheck.reason}`
          : "File ini masuk daftar blokir keamanan administrator.",
      },
      { status: 403 },
    );
  }

  const riskCheck = scanContentRisk({
    filename,
    mimeType,
    clientRiskScore,
    context: "upload",
  });

  const supabase = getSupabaseAdmin();
  const folderId = body.folderId ?? null;
  if (folderId) {
    const { data: folder } = await supabase
      .from("cloud_folders")
      .select("id")
      .eq("id", folderId)
      .eq("user_id", auth.user.id)
      .eq("is_trashed", false)
      .maybeSingle();
    if (!folder) {
      return NextResponse.json(
        { message: "Folder tujuan tidak ditemukan." },
        { status: 404 },
      );
    }
  }

  const mediaKind = inferMediaKind(mimeType, filename);

  // Per-user SHA-256 deduplication for new files (skip if uploading a new file version explicitly)
  if (!body.targetFileId) {
    const { data: existingObj } = await supabase
      .from("cloud_storage_objects")
      .select("id, thumbnail_path")
      .eq("owner_id", auth.user.id)
      .eq("sha256_hash", sha256Hash)
      .eq("original_size", totalSize)
      .limit(1)
      .maybeSingle<{ id: string; thumbnail_path: string | null }>();

    if (existingObj) {
      const { data: createdFile, error: fileErr } = await supabase
        .from("cloud_files")
        .insert({
          user_id: auth.user.id,
          folder_id: folderId,
          name: filename,
          mime_type: mimeType,
          media_kind: mediaKind,
          size_bytes: totalSize,
          thumbnail_path: existingObj.thumbnail_path,
          is_sensitive: riskCheck.autoSensitive,
          taken_at: body.takenAt ?? null,
          exif_meta: body.exifMeta ?? null,
        })
        .select("*")
        .single<{ id: string }>();

      if (!fileErr && createdFile) {
        const { data: version } = await supabase
          .from("cloud_file_versions")
          .insert({
            file_id: createdFile.id,
            storage_object_id: existingObj.id,
            version_number: 1,
            size_bytes: totalSize,
            exif_meta: body.exifMeta ?? null,
            taken_at: body.takenAt ?? null,
          })
          .select("id")
          .single<{ id: string }>();

        if (version) {
          await supabase
            .from("cloud_files")
            .update({ current_version_id: version.id })
            .eq("id", createdFile.id);
        }

        await supabase.rpc("cloud_adjust_storage_ref", {
          target_object_id: existingObj.id,
          delta: 1,
        });
        await supabase.rpc("cloud_adjust_used_bytes", {
          target_user_id: auth.user.id,
          delta: totalSize,
        });

        if (riskCheck.flagged) {
          void recordAutoModerationAlert({
            targetType: "upload_file",
            targetId: createdFile.id,
            reportedUserId: auth.user.id,
            reportedUserEmail: auth.user.email,
            category: riskCheck.category,
            reasons: riskCheck.reasons,
            fileName: filename,
          });
        }

        const { data: fullFile } = await supabase
          .from("cloud_files")
          .select("*")
          .eq("id", createdFile.id)
          .single();

        return NextResponse.json({
          deduplicated: true,
          file: fullFile,
        });
      }
    }
  }

  const totalChunks = Math.ceil(totalSize / CHUNK_SIZE_BYTES);
  const nowIso = new Date().toISOString();

  // Check if a pending resumable session already exists for this exact upload
  const { data: existingSession } = await supabase
    .from("cloud_upload_sessions")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("sha256_hash", sha256Hash)
    .eq("total_size", totalSize)
    .eq("filename", filename)
    .eq("status", "pending")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{
      id: string;
      chunk_size: number;
      total_chunks: number;
      encrypted_dek: string;
      thumbnail_path: string | null;
    }>();

  if (existingSession) {
    const { data: uploadedChunks } = await supabase
      .from("cloud_upload_chunks")
      .select("chunk_index")
      .eq("upload_id", existingSession.id)
      .returns<Array<{ chunk_index: number }>>();

    const doneSet = new Set((uploadedChunks ?? []).map((c) => c.chunk_index));
    const missingChunkIndices: number[] = [];
    for (let i = 0; i < existingSession.total_chunks; i++) {
      if (!doneSet.has(i)) missingChunkIndices.push(i);
    }

    const dekBase64 = decryptDek(existingSession.encrypted_dek);
    const uploadToken = await signUploadBridgeToken({
      uploadId: existingSession.id,
      userId: auth.user.id,
      totalChunks: existingSession.total_chunks,
      chunkSize: existingSession.chunk_size,
      dekBase64,
    });

    return NextResponse.json({
      deduplicated: false,
      resumed: true,
      uploadId: existingSession.id,
      uploadToken,
      bridgeUploadUrl: `${getBridgePublicUrl()}/upload-chunk`,
      chunkSize: existingSession.chunk_size,
      totalChunks: existingSession.total_chunks,
      missingChunkIndices,
      hasThumbnail: Boolean(existingSession.thumbnail_path),
    });
  }

  const dekBase64 = generateDekBase64();
  const encryptedDek = encryptDek(dekBase64);
  const expiresAt = new Date(
    Date.now() + UPLOAD_SESSION_TTL_HOURS * 3600 * 1000,
  ).toISOString();

  const { data: createdSession, error: sessError } = await supabase
    .from("cloud_upload_sessions")
    .insert({
      user_id: auth.user.id,
      folder_id: folderId,
      target_file_id: body.targetFileId ?? null,
      filename,
      mime_type: mimeType,
      media_kind: mediaKind,
      total_size: totalSize,
      sha256_hash: sha256Hash,
      chunk_size: CHUNK_SIZE_BYTES,
      total_chunks: totalChunks,
      encrypted_dek: encryptedDek,
      taken_at: body.takenAt ?? null,
      exif_meta: body.exifMeta ?? null,
      client_risk_score: clientRiskScore,
      is_sensitive_flagged: riskCheck.autoSensitive,
      expires_at: expiresAt,
    })
    .select("id")
    .single<{ id: string }>();

  if (sessError || !createdSession) {
    return NextResponse.json(
      { message: sessError?.message ?? "Failed to create upload session" },
      { status: 500 },
    );
  }

  const uploadToken = await signUploadBridgeToken({
    uploadId: createdSession.id,
    userId: auth.user.id,
    totalChunks,
    chunkSize: CHUNK_SIZE_BYTES,
    dekBase64,
  });

  const missingChunkIndices = Array.from({ length: totalChunks }, (_, i) => i);

  return NextResponse.json({
    deduplicated: false,
    resumed: false,
    uploadId: createdSession.id,
    uploadToken,
    bridgeUploadUrl: `${getBridgePublicUrl()}/upload-chunk`,
    chunkSize: CHUNK_SIZE_BYTES,
    totalChunks,
    missingChunkIndices,
    hasThumbnail: false,
  });
}
