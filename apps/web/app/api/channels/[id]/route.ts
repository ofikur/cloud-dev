import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { generateSlug } from "@/lib/crypto";
import { decrementStorageRefAndPurgeIfZero } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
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

  const supabase = getSupabaseAdmin();
  const canManage =
    check.membership.role === "owner" ||
    check.membership.role === "admin" ||
    auth.user.role === "admin";

  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase
      .from("cloud_channel_members")
      .select(
        "id, channel_id, user_id, role, invited_by, joined_at, user:cloud_users!cloud_channel_members_user_id_fkey(id, email, name, avatar_url)",
      )
      .eq("channel_id", check.channel.id)
      .order("joined_at", { ascending: true }),
    canManage
      ? supabase
          .from("cloud_channel_invites")
          .select("*")
          .eq("channel_id", check.channel.id)
          .order("created_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
  ]);

  return NextResponse.json({
    channel: {
      ...check.channel,
      my_role: check.membership.role,
      member_count: members?.length ?? 1,
    },
    members: members ?? [],
    invites: invites ?? [],
  });
}

export async function PATCH(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const check = await requireChannelMembership({
    channelId: context.params.id,
    userId: auth.user.id,
    requiredRoles: ["owner", "admin"],
    userRole: auth.user.role,
    allowGlobalAdmin: true,
  });
  if (!check.ok) return check.response;

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    description?: string | null;
    allowMemberPost?: boolean;
    rotateInviteCode?: boolean;
  };

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.name === "string") {
    const cleaned = body.name.trim();
    if (cleaned.length < 2 || cleaned.length > 64) {
      return NextResponse.json(
        { message: "Nama channel harus 2 sampai 64 karakter." },
        { status: 400 },
      );
    }
    patch.name = cleaned;
  }

  if (body.description !== undefined) {
    patch.description = body.description?.trim() || null;
  }

  if (typeof body.allowMemberPost === "boolean") {
    patch.allow_member_post = body.allowMemberPost;
  }

  if (body.rotateInviteCode) {
    patch.invite_code = generateSlug(12);
  }

  const supabase = getSupabaseAdmin();
  const { data: updated, error } = await supabase
    .from("cloud_channels")
    .update(patch)
    .eq("id", check.channel.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { message: error?.message ?? "Gagal memperbarui channel." },
      { status: 500 },
    );
  }

  return NextResponse.json({ channel: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const check = await requireChannelMembership({
    channelId: context.params.id,
    userId: auth.user.id,
    requiredRoles: ["owner", "admin"],
    userRole: auth.user.role,
    allowGlobalAdmin: true,
  });
  if (!check.ok) return check.response;

  const supabase = getSupabaseAdmin();

  const { data: posts } = await supabase
    .from("cloud_channel_posts")
    .select("storage_object_id")
    .eq("channel_id", check.channel.id)
    .not("storage_object_id", "is", null)
    .returns<Array<{ storage_object_id: string }>>();

  const { error } = await supabase
    .from("cloud_channels")
    .delete()
    .eq("id", check.channel.id);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  for (const post of posts ?? []) {
    await decrementStorageRefAndPurgeIfZero(post.storage_object_id).catch(
      () => null,
    );
  }

  return NextResponse.json({ ok: true });
}
