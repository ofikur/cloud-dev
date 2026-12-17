import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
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
  });
  if (!check.ok) return check.response;

  const body = (await req.json().catch(() => ({}))) as {
    isSensitive?: boolean;
  };

  const supabase = getSupabaseAdmin();
  const { data: post } = await supabase
    .from("cloud_channel_posts")
    .select("id, sender_id")
    .eq("id", context.params.postId)
    .eq("channel_id", check.channel.id)
    .maybeSingle<{ id: string; sender_id: string }>();

  if (!post) {
    return NextResponse.json(
      { message: "Pesan tidak ditemukan." },
      { status: 404 },
    );
  }

  const canModify =
    post.sender_id === auth.user.id ||
    check.membership.role === "owner" ||
    check.membership.role === "admin";

  if (!canModify) {
    return NextResponse.json(
      { message: "Tidak memiliki izin untuk mengubah pesan ini." },
      { status: 403 },
    );
  }

  const { data: updated, error } = await supabase
    .from("cloud_channel_posts")
    .update({ is_sensitive: Boolean(body.isSensitive) })
    .eq("id", post.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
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
    check.membership.role === "admin";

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
