import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/auth";
import { blockSha256Hash, blockStorageHashByObjectId } from "@/lib/moderation";
import { decrementStorageRefAndPurgeIfZero } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin();
  const [
    { data: reports, error: repErr },
    { data: activeShares, error: shareErr },
    { data: recentChannelPosts, error: postErr },
    { data: blockedHashes, error: hashErr },
  ] = await Promise.all([
    supabase
      .from("cloud_content_reports")
      .select(
        `
        *,
        reporter:cloud_users!cloud_content_reports_reporter_id_fkey(id, email, name, avatar_url),
        reported_user:cloud_users!cloud_content_reports_reported_user_id_fkey(id, email, name, avatar_url)
      `,
      )
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("cloud_share_links")
      .select(
        `
        id, slug, download_count, max_downloads, expires_at, is_revoked, created_at,
        creator:cloud_users!cloud_share_links_created_by_fkey(id, email, name),
        file:cloud_files(id, name, mime_type, size_bytes)
      `,
      )
      .eq("is_revoked", false)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("cloud_channel_posts")
      .select(
        `
        id, channel_id, sender_id, message, file_name, mime_type, size_bytes, is_sensitive, created_at,
        sender:cloud_users!cloud_channel_posts_sender_id_fkey(id, email, name),
        channel:cloud_channels!cloud_channel_posts_channel_id_fkey(id, name)
      `,
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("cloud_blocked_hashes")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (repErr || shareErr || postErr || hashErr) {
    return NextResponse.json(
      {
        message:
          repErr?.message ??
          shareErr?.message ??
          postErr?.message ??
          hashErr?.message ??
          "Gagal memuat moderasi.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    reports: reports ?? [],
    activeShares: activeShares ?? [],
    recentChannelPosts: recentChannelPosts ?? [],
    blockedHashes: blockedHashes ?? [],
  });
}

/**
 * Proactive admin takedown for active public share links or channel posts.
 */
export async function POST(req: Request) {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    action?:
      | "revoke_share"
      | "delete_channel_post"
      | "flag_sensitive_post"
      | "block_hash"
      | "unblock_hash";
    targetId?: string;
    sha256Hash?: string;
    fileName?: string;
    reason?: string;
    isSensitive?: boolean;
    blockHash?: boolean;
  };

  if (body.action === "block_hash") {
    const hash = body.sha256Hash?.trim().toLowerCase() ?? "";
    const ok = await blockSha256Hash({
      sha256Hash: hash,
      fileName: body.fileName ?? null,
      reason: body.reason ?? "Diblokir administrator dari panel moderasi.",
      adminId: auth.user.id,
    });
    if (!ok) {
      return NextResponse.json(
        { message: "SHA-256 hash harus berupa 64 karakter hex valid." },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "unblock_hash") {
    const hash = body.sha256Hash?.trim().toLowerCase() ?? "";
    if (!hash) {
      return NextResponse.json(
        { message: "sha256Hash wajib diisi." },
        { status: 400 },
      );
    }
    const supabase = getSupabaseAdmin();
    await supabase.from("cloud_blocked_hashes").delete().eq("sha256_hash", hash);
    return NextResponse.json({ ok: true });
  }

  const targetId = body.targetId?.trim();
  if (!targetId || !body.action) {
    return NextResponse.json(
      { message: "action dan targetId wajib diisi." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();

  if (body.action === "revoke_share") {
    const { error } = await supabase
      .from("cloud_share_links")
      .update({ is_revoked: true })
      .eq("id", targetId);

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "flag_sensitive_post") {
    const { error } = await supabase
      .from("cloud_channel_posts")
      .update({ is_sensitive: body.isSensitive !== false })
      .eq("id", targetId);

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete_channel_post") {
    const { data: post } = await supabase
      .from("cloud_channel_posts")
      .select("id, file_name, storage_object_id")
      .eq("id", targetId)
      .maybeSingle<{
        id: string;
        file_name: string | null;
        storage_object_id: string | null;
      }>();

    if (!post) {
      return NextResponse.json(
        { message: "Kiriman channel tidak ditemukan." },
        { status: 404 },
      );
    }

    if (body.blockHash && post.storage_object_id) {
      await blockStorageHashByObjectId({
        storageObjectId: post.storage_object_id,
        fileName: post.file_name,
        reason: "Dihapus & diblokir dari moderasi channel.",
        adminId: auth.user.id,
      }).catch(() => null);
    }

    const { error } = await supabase
      .from("cloud_channel_posts")
      .delete()
      .eq("id", post.id);

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }

    if (post.storage_object_id) {
      await decrementStorageRefAndPurgeIfZero(post.storage_object_id).catch(
        () => null,
      );
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ message: "Aksi tidak dikenali." }, { status: 400 });
}
