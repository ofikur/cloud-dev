import { NextResponse } from "next/server";

import { normalizeEmail, requireCloudUser } from "@/lib/auth";
import { ChannelRow } from "@/lib/channels";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const code = body.code?.trim();
  if (!code) {
    return NextResponse.json(
      { message: "Kode undangan channel wajib diisi." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();

  // Check limited/targeted channel invite first
  const { data: invite } = await supabase
    .from("cloud_channel_invites")
    .select("*")
    .eq("code", code)
    .maybeSingle<{
      id: string;
      channel_id: string;
      invited_email: string | null;
      invited_by: string | null;
      max_uses: number;
      used_count: number;
      expires_at: string | null;
    }>();

  let targetChannelId: string | null = null;
  let invitedBy: string | null = null;

  if (invite) {
    if (
      invite.invited_email &&
      normalizeEmail(invite.invited_email) !== normalizeEmail(auth.user.email)
    ) {
      return NextResponse.json(
        { message: "Undangan channel ini khusus untuk alamat email lain." },
        { status: 403 },
      );
    }

    if (invite.expires_at && new Date(invite.expires_at) <= new Date()) {
      return NextResponse.json(
        { message: "Tautan undangan channel sudah kedaluwarsa." },
        { status: 410 },
      );
    }

    if (invite.used_count >= invite.max_uses) {
      return NextResponse.json(
        { message: "Tautan undangan channel sudah mencapai batas pemakaian." },
        { status: 410 },
      );
    }

    const { data: claimed } = await supabase.rpc(
      "cloud_try_claim_channel_invite",
      { target_invite_id: invite.id },
    );
    if (!claimed) {
      return NextResponse.json(
        { message: "Undangan channel tidak lagi valid." },
        { status: 409 },
      );
    }

    targetChannelId = invite.channel_id;
    invitedBy = invite.invited_by;
  } else {
    // Fallback to channel's active share code
    const { data: channelByCode } = await supabase
      .from("cloud_channels")
      .select("id, owner_id")
      .eq("invite_code", code)
      .maybeSingle<{ id: string; owner_id: string }>();

    if (!channelByCode) {
      return NextResponse.json(
        { message: "Kode undangan channel tidak ditemukan." },
        { status: 404 },
      );
    }

    targetChannelId = channelByCode.id;
    invitedBy = channelByCode.owner_id;
  }

  const { data: existingMember } = await supabase
    .from("cloud_channel_members")
    .select("id")
    .eq("channel_id", targetChannelId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!existingMember) {
    const { error: joinErr } = await supabase
      .from("cloud_channel_members")
      .insert({
        channel_id: targetChannelId,
        user_id: auth.user.id,
        role: "member",
        invited_by: invitedBy,
      });

    if (joinErr) {
      return NextResponse.json({ message: joinErr.message }, { status: 500 });
    }
  }

  const { data: channel } = await supabase
    .from("cloud_channels")
    .select("*")
    .eq("id", targetChannelId)
    .single<ChannelRow>();

  return NextResponse.json({
    ok: true,
    alreadyMember: Boolean(existingMember),
    channel,
  });
}
