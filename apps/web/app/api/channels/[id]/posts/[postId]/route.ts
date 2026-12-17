import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { recordAutoModerationAlert, scanContentRisk } from "@/lib/moderation";
import { decrementStorageRefAndPurgeIfZero } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function PATCH(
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
    isSensitive?: boolean;
    message?: string | null;
  };

  const supabase = getSupabaseAdmin();
  const { data: post } = await supabase
    .from("cloud_channel_posts")
    .select("id, sender_id, storage_object_id, file_name, mime_type")
    .eq("id", context.params.postId)
    .eq("channel_id", check.channel.id)
    .maybeSingle<{
      id: string;
      sender_id: string;
      storage_object_id: string | null;
      file_name: string | null;
      mime_type: string | null;
    }>();

  if (!post) {
    return NextResponse.json(
      { message: "Pesan tidak ditemukan." },
      { status: 404 },
    );
  }

  const canModify =
    post.sender_id === auth.user.id ||
    check.membership.role === "owner" ||
    check.membership.role === "admin" ||
    auth.user.role === "admin";

  if (!canModify) {
    return NextResponse.json(
      { message: "Tidak memiliki izin untuk mengubah pesan ini." },
      { status: 403 },
    );
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.isSensitive === "boolean") {
    patch.is_sensitive = body.isSensitive;
  }

  let riskReasons: string[] = [];
  let riskCategory:
    | "nsfw"
    | "violence"
    | "malware"
    | "privacy"
    | "copyright"
    | "other" = "other";

  if (body.message !== undefined) {
    const cleanedMsg = body.message?.trim() || null;
    if (!cleanedMsg && !post.storage_object_id) {
      return NextResponse.json(
        { message: "Pesan teks tidak boleh dikosongkan." },
        { status: 400 },
      );
    }
    patch.message = cleanedMsg;
    if (cleanedMsg) {
      const risk = scanContentRisk({
        filename: post.file_name,
        mimeType: post.mime_type,
        message: cleanedMsg,
        context: "channel",
      });
      if (risk.autoSensitive) {
        patch.is_sensitive = true;
      }
      if (risk.flagged) {
        riskReasons = risk.reasons;
        riskCategory = risk.category;
      }
    }
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { message: "Tidak ada perubahan yang dikirim." },
      { status: 400 },
    );
  }

  const { data: updated, error } = await supabase
    .from("cloud_channel_posts")
    .update(patch)
    .eq("id", post.id)
    .select(
      `
      *,
      sender:cloud_users!cloud_channel_posts_sender_id_fkey(id, email, name, avatar_url)
    `,
    )
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  if (riskReasons.length > 0) {
    void recordAutoModerationAlert({
      targetType: "channel_post",
      targetId: post.id,
      reportedUserId: post.sender_id,
      category: riskCategory,
      reasons: riskReasons,
      fileName:
        post.file_name || String(patch.message ?? "").slice(0, 80) || "Pesan Channel",
    });
  }

  return NextResponse.json({ post: updated });
}

export async function DELETE(
  _req: Request,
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

  const supabase = getSupabaseAdmin();
  const { data: post } = await supabase
    .from("cloud_channel_posts")
    .select("id, sender_id, storage_object_id")
    .eq("id", context.params.postId)
    .eq("channel_id", check.channel.id)
    .maybeSingle<{
      id: string;
      sender_id: string;
      storage_object_id: string | null;
    }>();

  if (!post) {
    return NextResponse.json(
      { message: "Pesan tidak ditemukan." },
      { status: 404 },
    );
  }

  const canDelete =
    post.sender_id === auth.user.id ||
    check.membership.role === "owner" ||
    check.membership.role === "admin" ||
    auth.user.role === "admin";

  if (!canDelete) {
    return NextResponse.json(
      { message: "Tidak memiliki izin untuk menghapus pesan ini." },
      { status: 403 },
    );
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
