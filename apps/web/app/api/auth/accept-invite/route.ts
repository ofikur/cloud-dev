import { NextResponse } from "next/server";
import { CloudUser, DEFAULT_USER_QUOTA_BYTES } from "@ofikur-cloud/shared";

import {
  getSessionIdentity,
  normalizeEmail,
  resolveCloudUserByEmail,
} from "@/lib/auth";
import { claimPendingEmailChannelInvites } from "@/lib/channels";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const identity = await getSessionIdentity();
  if (!identity) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const existing = await resolveCloudUserByEmail(identity);
  if (existing) {
    if (!existing.is_active) {
      return NextResponse.json(
        {
          message:
            existing.ban_reason ||
            "Akun ini sedang dalam status ban oleh admin.",
        },
        { status: 403 },
      );
    }
    return NextResponse.json({ user: existing, alreadyActive: true });
  }

  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const code = body.code?.trim();
  if (!code) {
    return NextResponse.json(
      { message: "Kode undangan wajib diisi." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: invite, error: inviteError } = await supabase
    .from("cloud_invites")
    .select("*")
    .eq("code", code)
    .maybeSingle<{
      id: string;
      allowed_email: string | null;
      max_uses: number;
      used_count: number;
      expires_at: string | null;
    }>();

  if (inviteError || !invite) {
    return NextResponse.json(
      { message: "Kode undangan tidak ditemukan." },
      { status: 404 },
    );
  }

  if (invite.expires_at && new Date(invite.expires_at) <= new Date()) {
    return NextResponse.json(
      { message: "Kode undangan sudah kedaluwarsa." },
      { status: 403 },
    );
  }

  if (invite.used_count >= invite.max_uses) {
    return NextResponse.json(
      { message: "Kode undangan sudah mencapai batas penggunaan." },
      { status: 403 },
    );
  }

  if (
    invite.allowed_email &&
    normalizeEmail(invite.allowed_email) !== identity.email
  ) {
    return NextResponse.json(
      { message: "Kode undangan ini khusus untuk alamat email lain." },
      { status: 403 },
    );
  }

  const { data: updatedInvite, error: claimError } = await supabase
    .from("cloud_invites")
    .update({ used_count: invite.used_count + 1 })
    .eq("id", invite.id)
    .eq("used_count", invite.used_count)
    .select("id")
    .maybeSingle();

  if (claimError || !updatedInvite) {
    return NextResponse.json(
      { message: "Gagal memproses kode undangan, silakan coba lagi." },
      { status: 409 },
    );
  }

  const { data: createdUser, error: userError } = await supabase
    .from("cloud_users")
    .insert({
      email: identity.email,
      name: identity.name,
      avatar_url: identity.avatarUrl,
      role: "member",
      quota_bytes: DEFAULT_USER_QUOTA_BYTES,
    })
    .select("*")
    .single<CloudUser>();

  if (userError || !createdUser) {
    return NextResponse.json(
      { message: userError?.message ?? "Gagal membuat akun pengguna." },
      { status: 500 },
    );
  }

  await claimPendingEmailChannelInvites(createdUser.id, createdUser.email).catch(
    () => 0,
  );

  await supabase
    .from("cloud_access_requests")
    .update({
      status: "approved",
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("email", createdUser.email);

  return NextResponse.json({ user: createdUser }, { status: 201 });
}
