import { NextResponse } from "next/server";
import { ChannelMemberRole } from "@ofikur-cloud/shared";

import { normalizeEmail } from "./auth";
import { getSupabaseAdmin } from "./supabaseAdmin";

export interface ChannelRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  owner_id: string;
  invite_code: string;
  allow_member_post: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChannelMembership {
  id: string;
  channel_id: string;
  user_id: string;
  role: ChannelMemberRole;
}

export function slugifyChannelName(raw: string, suffix: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return `${base || "channel"}-${suffix.toLowerCase()}`;
}

export async function requireChannelMembership(params: {
  channelId: string;
  userId: string;
  requiredRoles?: ChannelMemberRole[];
  userRole?: "admin" | "member";
  allowGlobalAdmin?: boolean;
}): Promise<
  | { ok: true; channel: ChannelRow; membership: ChannelMembership }
  | { ok: false; response: NextResponse }
> {
  const supabase = getSupabaseAdmin();

  const [{ data: channel }, { data: existingMembership }] = await Promise.all([
    supabase
      .from("cloud_channels")
      .select("*")
      .eq("id", params.channelId)
      .maybeSingle<ChannelRow>(),
    supabase
      .from("cloud_channel_members")
      .select("id, channel_id, user_id, role")
      .eq("channel_id", params.channelId)
      .eq("user_id", params.userId)
      .maybeSingle<ChannelMembership>(),
  ]);

  const isGlobalAdmin = Boolean(
    params.allowGlobalAdmin && params.userRole === "admin",
  );

  if (!channel || (!existingMembership && !isGlobalAdmin)) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "Channel tidak ditemukan atau Anda belum diundang ke channel ini." },
        { status: 404 },
      ),
    };
  }

  const membership: ChannelMembership = existingMembership ?? {
    id: "global-admin",
    channel_id: channel.id,
    user_id: params.userId,
    role: "admin",
  };

  const hasRole =
    !params.requiredRoles ||
    params.requiredRoles.includes(membership.role) ||
    isGlobalAdmin;

  if (!hasRole) {
    return {
      ok: false,
      response: NextResponse.json(
        { message: "Aksi ini hanya tersedia untuk pemilik atau admin channel." },
        { status: 403 },
      ),
    };
  }

  return { ok: true, channel, membership };
}

/**
 * Auto-claims any active channel invite explicitly addressed to the current user's email.
 */
export async function claimPendingEmailChannelInvites(
  userId: string,
  email: string,
): Promise<number> {
  const normalized = normalizeEmail(email);
  if (!normalized) return 0;

  const supabase = getSupabaseAdmin();
  const { data: invites } = await supabase
    .from("cloud_channel_invites")
    .select("id, channel_id, invited_by, max_uses, used_count, expires_at")
    .ilike("invited_email", normalized)
    .limit(50)
    .returns<
      Array<{
        id: string;
        channel_id: string;
        invited_by: string | null;
        max_uses: number;
        used_count: number;
        expires_at: string | null;
      }>
    >();

  if (!invites || invites.length === 0) return 0;

  const now = Date.now();
  let joinedCount = 0;

  for (const inv of invites) {
    if (inv.used_count >= inv.max_uses) continue;
    if (inv.expires_at && new Date(inv.expires_at).getTime() <= now) continue;

    const { data: claimed } = await supabase.rpc(
      "cloud_try_claim_channel_invite",
      { target_invite_id: inv.id },
    );
    if (!claimed) continue;

    const { error } = await supabase
      .from("cloud_channel_members")
      .upsert(
        {
          channel_id: inv.channel_id,
          user_id: userId,
          role: "member",
          invited_by: inv.invited_by,
        },
        { onConflict: "channel_id,user_id", ignoreDuplicates: true },
      );

    if (!error) joinedCount++;
  }

  return joinedCount;
}
