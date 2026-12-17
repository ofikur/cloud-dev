import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    folderId?: string | null;
  };
  const folderId = body.folderId ?? null;

  const supabase = getSupabaseAdmin();
  const { data: transfer } = await supabase
    .from("cloud_user_transfers")
    .select("*")
    .eq("id", context.params.id)
    .eq("recipient_id", auth.user.id)
    .maybeSingle<{
      id: string;
      storage_object_id: string;
      file_name: string;
      mime_type: string;
      media_kind: "photo" | "video" | "audio" | "document" | "other";
      size_bytes: number;
      thumbnail_path: string | null;
      status: string;
      expires_at: string | null;
    }>();

  if (!transfer) {
    return NextResponse.json({ message: "Transfer not found" }, { status: 404 });
  }

  if (transfer.status !== "pending") {
    return NextResponse.json(
      { message: `Transfer sudah berstatus ${transfer.status}.` },
      { status: 409 },
    );
  }

  if (transfer.expires_at && new Date(transfer.expires_at) <= new Date()) {
    return NextResponse.json(
      { message: "Transfer sudah kedaluwarsa." },
      { status: 410 },
    );
  }

  if (
    Number(auth.user.used_bytes) + Number(transfer.size_bytes) >
    Number(auth.user.quota_bytes)
  ) {
    return NextResponse.json(
      { message: "Kuota penyimpanan Anda tidak mencukupi." },
      { status: 413 },
    );
  }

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

  // Atomically claim the transfer before creating the new logical file
  const { data: claimed } = await supabase
    .from("cloud_user_transfers")
    .update({ status: "saved" })
    .eq("id", transfer.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (!claimed) {
    return NextResponse.json(
      { message: "Transfer sudah diproses." },
      { status: 409 },
    );
  }

  const { data: createdFile, error: fileErr } = await supabase
    .from("cloud_files")
    .insert({
      user_id: auth.user.id,
      folder_id: folderId,
      name: transfer.file_name,
      mime_type: transfer.mime_type,
      media_kind: transfer.media_kind,
      size_bytes: transfer.size_bytes,
      thumbnail_path: transfer.thumbnail_path,
    })
    .select("id")
    .single<{ id: string }>();

  if (fileErr || !createdFile) {
    return NextResponse.json(
      { message: fileErr?.message ?? "Gagal menyimpan file" },
      { status: 500 },
    );
  }

  const { data: version } = await supabase
    .from("cloud_file_versions")
    .insert({
      file_id: createdFile.id,
      storage_object_id: transfer.storage_object_id,
      version_number: 1,
      size_bytes: transfer.size_bytes,
    })
    .select("id")
    .single<{ id: string }>();

  if (version) {
    await supabase
      .from("cloud_files")
      .update({ current_version_id: version.id })
      .eq("id", createdFile.id);
  }

  await supabase
    .from("cloud_user_transfers")
    .update({ saved_file_id: createdFile.id })
    .eq("id", transfer.id);

  await supabase.rpc("cloud_adjust_storage_ref", {
    target_object_id: transfer.storage_object_id,
    delta: 1,
  });
  await supabase.rpc("cloud_adjust_used_bytes", {
    target_user_id: auth.user.id,
    delta: Number(transfer.size_bytes),
  });

  const { data: fullFile } = await supabase
    .from("cloud_files")
    .select("*")
    .eq("id", createdFile.id)
    .single();

  return NextResponse.json({ ok: true, file: fullFile });
}
