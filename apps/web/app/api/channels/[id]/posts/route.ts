import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { recordAutoModerationAlert, scanContentRisk } from "@/lib/moderation";
import {
  createThumbnailSignedUrlMap,
  getSupabaseAdmin,
} from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: { id: string } },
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

  const { searchParams } = new URL(req.url);
  const filesOnly = searchParams.get("filesOnly") === "true";
  const q = searchParams.get("q")?.trim() || "";

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("cloud_channel_posts")
    .select(
      `
      *,
      sender:cloud_users!cloud_channel_posts_sender_id_fkey(id, email, name, avatar_url)
    `,
    )
    .eq("channel_id", check.channel.id);

  if (filesOnly) {
    query = query.not("storage_object_id", "is", null);
  }

  if (q) {
    const safe = q.replace(/[,%]/g, "");
    query = query.or(`file_name.ilike.%${safe}%,message.ilike.%${safe}%`);
  }

  const { data: posts, error } = await query
    .order("created_at", { ascending: !filesOnly })
    .limit(200)
    .returns<Array<{ thumbnail_path: string | null } & Record<string, unknown>>>();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  const thumbMap = await createThumbnailSignedUrlMap(
    (posts ?? []).map((p) => p.thumbnail_path),
  );

  const enriched = (posts ?? []).map((post) => ({
    ...post,
    thumbnail_url: post.thumbnail_path
      ? thumbMap.get(post.thumbnail_path) ?? null
      : null,
  }));

  return NextResponse.json({ posts: enriched });
}

export async function POST(
  req: Request,
  context: { params: { id: string } },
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

  const canPost =
    check.channel.allow_member_post ||
    check.membership.role === "owner" ||
    check.membership.role === "admin" ||
    auth.user.role === "admin";

  if (!canPost) {
    return NextResponse.json(
      { message: "Hanya pemilik atau admin channel yang dapat mengirim pesan di channel ini." },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    message?: string | null;
    fileId?: string | null;
    isSensitive?: boolean;
  };

  const message = body.message?.trim() || null;
  const fileId = body.fileId?.trim() || null;
  let isSensitive = Boolean(body.isSensitive);

  if (!message && !fileId) {
    return NextResponse.json(
      { message: "Tulis pesan atau pilih file terlebih dahulu." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();

  let fileFields: {
    source_file_id: string | null;
    storage_object_id: string | null;
    file_name: string | null;
    mime_type: string | null;
    media_kind: string | null;
    size_bytes: number | null;
    thumbnail_path: string | null;
  } = {
    source_file_id: null,
    storage_object_id: null,
    file_name: null,
    mime_type: null,
    media_kind: null,
    size_bytes: null,
    thumbnail_path: null,
  };

  if (fileId) {
    const { data: file } = await supabase
      .from("cloud_files")
      .select(
        "id, user_id, name, mime_type, media_kind, size_bytes, thumbnail_path, current_version_id, is_sensitive, is_trashed",
      )
      .eq("id", fileId)
      .eq("user_id", auth.user.id)
      .eq("is_trashed", false)
      .maybeSingle<{
        id: string;
        user_id: string;
        name: string;
        mime_type: string;
        media_kind: string;
        size_bytes: number;
        thumbnail_path: string | null;
        current_version_id: string | null;
        is_sensitive: boolean;
        is_trashed: boolean;
      }>();

    if (!file || !file.current_version_id) {
      return NextResponse.json(
        { message: "File tidak ditemukan di Drive Anda." },
        { status: 404 },
      );
    }

    if (file.is_sensitive) {
      isSensitive = true;
    }

    const { data: version } = await supabase
      .from("cloud_file_versions")
      .select("storage_object_id")
      .eq("id", file.current_version_id)
      .maybeSingle<{ storage_object_id: string }>();

    if (!version) {
      return NextResponse.json(
        { message: "Versi file tidak tersedia." },
        { status: 404 },
      );
    }

    fileFields = {
      source_file_id: file.id,
      storage_object_id: version.storage_object_id,
      file_name: file.name,
      mime_type: file.mime_type,
      media_kind: file.media_kind,
      size_bytes: Number(file.size_bytes),
      thumbnail_path: file.thumbnail_path,
    };
  }

  const riskCheck = scanContentRisk({
    filename: fileFields.file_name,
    mimeType: fileFields.mime_type,
    message,
    context: "channel",
  });
  if (riskCheck.autoSensitive) {
    isSensitive = true;
  }

  const { data: created, error } = await supabase
    .from("cloud_channel_posts")
    .insert({
      channel_id: check.channel.id,
      sender_id: auth.user.id,
      message,
      is_sensitive: isSensitive,
      ...fileFields,
    })
    .select(
      `
      *,
      sender:cloud_users!cloud_channel_posts_sender_id_fkey(id, email, name, avatar_url)
    `,
    )
    .single<{ id: string; thumbnail_path: string | null } & Record<string, unknown>>();

  if (error || !created) {
    return NextResponse.json(
      { message: error?.message ?? "Gagal mengirim ke channel." },
      { status: 500 },
    );
  }

  if (fileFields.storage_object_id) {
    await supabase.rpc("cloud_adjust_storage_ref", {
      target_object_id: fileFields.storage_object_id,
      delta: 1,
    });
  }

  await supabase
    .from("cloud_channels")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", check.channel.id);

  if (riskCheck.flagged || isSensitive) {
    void recordAutoModerationAlert({
      targetType: "channel_post",
      targetId: created.id,
      reportedUserId: auth.user.id,
      reportedUserEmail: auth.user.email,
      category: riskCheck.flagged ? riskCheck.category : "nsfw",
      reasons:
        riskCheck.reasons.length > 0
          ? riskCheck.reasons
          : ["File/pesan channel ditandai sensitif"],
      fileName: fileFields.file_name || message?.slice(0, 80) || "Kiriman Channel",
    });
  }

  const thumbMap = await createThumbnailSignedUrlMap([created.thumbnail_path]);
  return NextResponse.json(
    {
      post: {
        ...created,
        thumbnail_url: created.thumbnail_path
          ? thumbMap.get(created.thumbnail_path) ?? null
          : null,
      },
    },
    { status: 201 },
  );
}
