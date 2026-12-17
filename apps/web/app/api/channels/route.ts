import { NextResponse } from "next/server";

import { normalizeEmail, requireCloudUser } from "@/lib/auth";
import {
  ChannelRow,
  claimPendingEmailChannelInvites,
  slugifyChannelName,
} from "@/lib/channels";
import { generateSlug } from "@/lib/crypto";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  await claimPendingEmailChannelInvites(auth.user.id, auth.user.email).catch(
    () => 0,
  );

  const supabase = getSupabaseAdmin();
  const [{ data: memberships, error: memErr }, { data: allChannels, error: chErr }] =
    await Promise.all([
      supabase
        .from("cloud_channel_members")
        .select("channel_id, role, joined_at, channel:cloud_channels(*)")
        .eq("user_id", auth.user.id)
        .order("joined_at", { ascending: false })
        .returns<
          Array<{
            channel_id: string;
            role: "owner" | "admin" | "member";
            joined_at: string;
            channel: ChannelRow | null;
          }>
        >(),
      auth.user.role === "admin"
        ? supabase
            .from("cloud_channels")
            .select("*")
            .order("updated_at", { ascending: false })
            .limit(200)
            .returns<ChannelRow[]>()
        : Promise.resolve({ data: null, error: null }),
    ]);

  if (memErr || chErr) {
    return NextResponse.json(
      { message: memErr?.message ?? chErr?.message ?? "Gagal memuat channel." },
      { status: 500 },
    );
  }

  const membershipMap = new Map<
    string,
    { role: "owner" | "admin" | "member"; channel: ChannelRow }
  >();
  for (const m of memberships ?? []) {
    if (m.channel) {
      membershipMap.set(m.channel.id, { role: m.role, channel: m.channel });
    }
  }

  // Allow global CloudODev administrators to see and manage all channels
  if (auth.user.role === "admin" && allChannels) {
    for (const ch of allChannels) {
      if (!membershipMap.has(ch.id)) {
        membershipMap.set(ch.id, { role: "admin", channel: ch });
      }
    }
  }

  const validChannels = Array.from(membershipMap.values());

  if (validChannels.length === 0) {
    return NextResponse.json({ channels: [] });
  }

  const channelIds = validChannels.map((m) => m.channel.id);

  const [{ data: memberRows }, { data: postRows }] = await Promise.all([
    supabase
      .from("cloud_channel_members")
      .select("channel_id")
      .in("channel_id", channelIds)
      .returns<Array<{ channel_id: string }>>(),
    supabase
      .from("cloud_channel_posts")
      .select("channel_id, created_at")
      .in("channel_id", channelIds)
      .order("created_at", { ascending: false })
      .limit(500)
      .returns<Array<{ channel_id: string; created_at: string }>>(),
  ]);

  const memberCountMap = new Map<string, number>();
  for (const row of memberRows ?? []) {
    memberCountMap.set(row.channel_id, (memberCountMap.get(row.channel_id) ?? 0) + 1);
  }

  const postCountMap = new Map<string, number>();
  const lastPostMap = new Map<string, string>();
  for (const row of postRows ?? []) {
    postCountMap.set(row.channel_id, (postCountMap.get(row.channel_id) ?? 0) + 1);
    if (!lastPostMap.has(row.channel_id)) {
      lastPostMap.set(row.channel_id, row.created_at);
    }
  }

  const channels = validChannels
    .map((m) => ({
      ...m.channel,
      my_role: m.role,
      member_count: memberCountMap.get(m.channel.id) ?? 1,
      post_count: postCountMap.get(m.channel.id) ?? 0,
      last_post_at: lastPostMap.get(m.channel.id) ?? null,
    }))
    .sort((a, b) => {
      const aTime = new Date(a.last_post_at ?? a.updated_at).getTime();
      const bTime = new Date(b.last_post_at ?? b.updated_at).getTime();
      return bTime - aTime;
    });

  return NextResponse.json({ channels });
}

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    description?: string | null;
    allowMemberPost?: boolean;
    inviteUserIds?: string[];
    inviteEmails?: string[];
  };

  const name = body.name?.trim();
  if (!name || name.length < 2 || name.length > 64) {
    return NextResponse.json(
      { message: "Nama channel harus 2 sampai 64 karakter." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const slugSuffix = generateSlug(4).toLowerCase();
  const slug = slugifyChannelName(name, slugSuffix);
  const inviteCode = generateSlug(12);

  const { data: channel, error: chErr } = await supabase
    .from("cloud_channels")
    .insert({
      name,
      slug,
      description: body.description?.trim() || null,
      owner_id: auth.user.id,
      invite_code: inviteCode,
      allow_member_post: body.allowMemberPost !== false,
    })
    .select("*")
    .single<ChannelRow>();

  if (chErr || !channel) {
    return NextResponse.json(
      { message: chErr?.message ?? "Gagal membuat channel." },
      { status: 500 },
    );
  }

  const { error: ownerMemErr } = await supabase
    .from("cloud_channel_members")
    .insert({
      channel_id: channel.id,
      user_id: auth.user.id,
      role: "owner",
      invited_by: auth.user.id,
    });

  if (ownerMemErr) {
    await supabase.from("cloud_channels").delete().eq("id", channel.id);
    return NextResponse.json(
      { message: ownerMemErr.message },
      { status: 500 },
    );
  }

  // Optionally add initial invited users right when creating the channel
  const userIds = Array.from(
    new Set((body.inviteUserIds ?? []).map((id) => id.trim()).filter(Boolean)),
  ).filter((id) => id !== auth.user.id);

  let addedMembers = 0;
  let pendingInvites = 0;

  if (userIds.length > 0) {
    const { data: activeUsers } = await supabase
      .from("cloud_users")
      .select("id")
      .eq("is_active", true)
      .in("id", userIds)
      .returns<Array<{ id: string }>>();

    if (activeUsers && activeUsers.length > 0) {
      await supabase.from("cloud_channel_members").upsert(
        activeUsers.map((u) => ({
          channel_id: channel.id,
          user_id: u.id,
          role: "member",
          invited_by: auth.user.id,
        })),
        { onConflict: "channel_id,user_id", ignoreDuplicates: true },
      );
      addedMembers += activeUsers.length;
    }
  }

  const rawEmails = Array.from(
    new Set(
      (body.inviteEmails ?? [])
        .map((e) => normalizeEmail(e))
        .filter((e) => e && e !== normalizeEmail(auth.user.email)),
    ),
  );

  for (const email of rawEmails) {
    const { data: existingUser } = await supabase
      .from("cloud_users")
      .select("id, is_active")
      .eq("email", email)
      .maybeSingle<{ id: string; is_active: boolean }>();

    if (existingUser && existingUser.is_active) {
      await supabase.from("cloud_channel_members").upsert(
        {
          channel_id: channel.id,
          user_id: existingUser.id,
          role: "member",
          invited_by: auth.user.id,
        },
        { onConflict: "channel_id,user_id", ignoreDuplicates: true },
      );
      addedMembers++;
    } else {
      await supabase.from("cloud_channel_invites").insert({
        channel_id: channel.id,
        code: generateSlug(10),
        invited_email: email,
        invited_by: auth.user.id,
        max_uses: 1,
      });
      pendingInvites++;
    }
  }

  return NextResponse.json(
    {
      channel: {
        ...channel,
        my_role: "owner",
        member_count: 1 + addedMembers,
        post_count: 0,
        last_post_at: null,
      },
      addedMembers,
      pendingInvites,
    },
    { status: 201 },
  );
}
