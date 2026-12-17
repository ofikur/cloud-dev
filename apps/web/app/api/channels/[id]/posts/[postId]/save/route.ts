import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: { id: string; postId: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const check = await requireChannelMembership({
    channelId: context.params.id,
    userId: auth.user.id,
    userRole: auth.user.role,
    allowGlobalAdmin: true,
  });
  if (!check.ok) return check.response;

  const body = (await req.json().catch(() => ({}))) as {
    folderId?: string | null;
  };
  const folderId = body.folderId ?? null;

  const supabase = getSupabaseAdmin();
  const { data: post } = await supabase
    .from("cloud_channel_posts")
    .select(
      "id, storage_object_id, file_name, mime_type, media_kind, size_bytes, thumbnail_path",
    )
    .eq("id", context.params.postId)
    .eq("channel_id", check.channel.id)
    .maybeSingle<{
      id: string;
      storage_object_id: string | null;
      file_name: string | null;
      mime_type: string | null;
      media_kind: "photo" | "video" | "audio" | "document" | "other" | null;
      size_bytes: number | null;
      thumbnail_path: string | null;
    }>();

  if (!post || !post.storage_object_id || post.size_bytes == null) {
    return NextResponse.json(
      { message: "File tidak ditemukan pada pesan channel ini." },
      { status: 404 },
    );
  }

  if (
    Number(auth.user.used_bytes) + Number(post.size_bytes) >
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

  const { data: createdFile, error: fileErr } = await supabase
    .from("cloud_files")
    .insert({
      user_id: auth.user.id,
      folder_id: folderId,
      name: post.file_name || "file",
      mime_type: post.mime_type || "application/octet-stream",
      media_kind: post.media_kind || "other",
      size_bytes: post.size_bytes,
      thumbnail_path: post.thumbnail_path,
    })
    .select("id")
    .single<{ id: string }>();

  if (fileErr || !createdFile) {
    return NextResponse.json(
      { message: fileErr?.message ?? "Gagal menyimpan file ke Drive." },
      { status: 500 },
    );
  }

  const { data: version } = await supabase
    .from("cloud_file_versions")
    .insert({
      file_id: createdFile.id,
      storage_object_id: post.storage_object_id,
      version_number: 1,
      size_bytes: post.size_bytes,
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
    target_object_id: post.storage_object_id,
    delta: 1,
  });
  await supabase.rpc("cloud_adjust_used_bytes", {
    target_user_id: auth.user.id,
    delta: Number(post.size_bytes),
  });

  const { data: fullFile } = await supabase
    .from("cloud_files")
    .select("*")
    .eq("id", createdFile.id)
    .single();

  return NextResponse.json({ ok: true, file: fullFile }, { status: 201 });
}
