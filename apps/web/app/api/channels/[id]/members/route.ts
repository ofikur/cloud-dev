import { NextResponse } from "next/server";

import { normalizeEmail, requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { generateSlug } from "@/lib/crypto";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(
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
    userId?: string;
    email?: string;
    createLink?: boolean;
    maxUses?: number;
    expiresInHours?: number | null;
  };

  const supabase = getSupabaseAdmin();

  if (body.createLink) {
    const expiresAt =
      typeof body.expiresInHours === "number" && body.expiresInHours > 0
        ? new Date(Date.now() + body.expiresInHours * 3600 * 1000).toISOString()
        : null;

    const { data: invite, error } = await supabase
      .from("cloud_channel_invites")
      .insert({
        channel_id: check.channel.id,
        code: generateSlug(10),
        invited_email: null,
        invited_by: auth.user.id,
        max_uses: Math.max(1, Math.min(200, Number(body.maxUses || 25))),
        expires_at: expiresAt,
      })
      .select("*")
      .single();

    if (error || !invite) {
      return NextResponse.json(
        { message: error?.message ?? "Gagal membuat tautan undangan channel." },
        { status: 500 },
      );
    }

    return NextResponse.json({ invite }, { status: 201 });
  }

  let targetUser:
    | { id: string; email: string; name: string | null; is_active: boolean }
    | null = null;

  if (body.userId?.trim()) {
    const { data } = await supabase
      .from("cloud_users")
      .select("id, email, name, is_active")
      .eq("id", body.userId.trim())
      .maybeSingle<{
        id: string;
        email: string;
        name: string | null;
        is_active: boolean;
      }>();
    targetUser = data;
  } else if (body.email?.trim()) {
    const email = normalizeEmail(body.email);
    if (!email.includes("@")) {
      return NextResponse.json(
        { message: "Format email tidak valid." },
        { status: 400 },
      );
    }

    const { data } = await supabase
      .from("cloud_users")
      .select("id, email, name, is_active")
      .eq("email", email)
      .maybeSingle<{
        id: string;
        email: string;
        name: string | null;
        is_active: boolean;
      }>();

    if (!data) {
      // Save pending channel invite for this email
      const { data: invite, error } = await supabase
        .from("cloud_channel_invites")
        .insert({
          channel_id: check.channel.id,
          code: generateSlug(10),
          invited_email: email,
          invited_by: auth.user.id,
          max_uses: 1,
        })
        .select("*")
        .single();

      if (error || !invite) {
        return NextResponse.json(
          { message: error?.message ?? "Gagal membuat undangan email." },
          { status: 500 },
        );
      }

      return NextResponse.json(
        {
          mode: "pending_email_invite",
          message: `User ${email} belum terdaftar di CloudODev. Undangan channel disimpan dan akan aktif otomatis saat email tersebut login setelah diundang ke CloudODev.`,
          invite,
        },
        { status: 201 },
      );
    }

    targetUser = data;
  } else {
    return NextResponse.json(
      { message: "Pilih user atau masukkan alamat email." },
      { status: 400 },
    );
  }

  if (!targetUser || !targetUser.is_active) {
    return NextResponse.json(
      { message: "User tidak ditemukan atau tidak aktif." },
      { status: 404 },
    );
  }

  const { data: member, error: memErr } = await supabase
    .from("cloud_channel_members")
    .upsert(
      {
        channel_id: check.channel.id,
        user_id: targetUser.id,
        role: "member",
        invited_by: auth.user.id,
      },
      { onConflict: "channel_id,user_id" },
    )
    .select(
      "id, channel_id, user_id, role, invited_by, joined_at, user:cloud_users!cloud_channel_members_user_id_fkey(id, email, name, avatar_url)",
    )
    .single();

  if (memErr) {
    return NextResponse.json({ message: memErr.message }, { status: 500 });
  }

  return NextResponse.json({ mode: "added", member }, { status: 201 });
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

  // Only the channel owner or global CloudODev admin may promote/demote roles
  if (check.membership.role !== "owner" && auth.user.role !== "admin") {
    return NextResponse.json(
      { message: "Hanya pemilik channel atau admin CloudODev yang dapat mengubah role anggota." },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    userId?: string;
    role?: "admin" | "member";
  };

  const targetUserId = body.userId?.trim();
  const nextRole = body.role;
  if (!targetUserId || (nextRole !== "admin" && nextRole !== "member")) {
    return NextResponse.json(
      { message: "userId dan role (admin/member) wajib diisi." },
      { status: 400 },
    );
  }

  if (targetUserId === check.channel.owner_id) {
    return NextResponse.json(
      { message: "Role pemilik channel tidak dapat diubah." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: updated, error } = await supabase
    .from("cloud_channel_members")
    .update({ role: nextRole })
    .eq("channel_id", check.channel.id)
    .eq("user_id", targetUserId)
    .select(
      "id, channel_id, user_id, role, invited_by, joined_at, user:cloud_users!cloud_channel_members_user_id_fkey(id, email, name, avatar_url)",
    )
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json(
      { message: error?.message ?? "Anggota channel tidak ditemukan." },
      { status: error ? 500 : 404 },
    );
  }

  return NextResponse.json({ member: updated });
}

export async function DELETE(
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
  const inviteId = searchParams.get("inviteId")?.trim();
  const targetUserId = searchParams.get("userId")?.trim() || auth.user.id;
  const isSelf = targetUserId === auth.user.id;
  const canManage =
    check.membership.role === "owner" ||
    check.membership.role === "admin" ||
    auth.user.role === "admin";

  const supabase = getSupabaseAdmin();

  if (inviteId) {
    if (!canManage) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }
    const { error } = await supabase
      .from("cloud_channel_invites")
      .delete()
      .eq("id", inviteId)
      .eq("channel_id", check.channel.id);

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!isSelf && !canManage) {
    return NextResponse.json(
      { message: "Hanya pemilik atau admin channel yang dapat mengeluarkan anggota." },
      { status: 403 },
    );
  }

  if (targetUserId === check.channel.owner_id) {
    return NextResponse.json(
      { message: "Pemilik channel tidak dapat keluar; hapus channel jika ingin menutupnya." },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("cloud_channel_members")
    .delete()
    .eq("channel_id", check.channel.id)
    .eq("user_id", targetUserId);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
