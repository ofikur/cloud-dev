import { NextResponse } from "next/server";

import { normalizeEmail, requireAdminUser } from "@/lib/auth";
import { generateSlug } from "@/lib/crypto";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin();
  const [{ data: invites, error: invErr }, { data: users, error: usrErr }] =
    await Promise.all([
      supabase
        .from("cloud_invites")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("cloud_users")
        .select("id, email, name, avatar_url, role, quota_bytes, used_bytes, is_active, ban_reason, banned_at, created_at")
        .order("created_at", { ascending: false }),
    ]);

  if (invErr || usrErr) {
    return NextResponse.json(
      { message: invErr?.message ?? usrErr?.message ?? "Query failed" },
      { status: 500 },
    );
  }

  return NextResponse.json({ invites: invites ?? [], users: users ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    allowedEmail?: string;
    note?: string;
    maxUses?: number;
    expiresInHours?: number | null;
  };

  const allowedEmail = body.allowedEmail ? normalizeEmail(body.allowedEmail) : null;
  const maxUses = Math.max(1, Math.min(100, Number(body.maxUses) || 1));
  const expiresAt =
    typeof body.expiresInHours === "number" && body.expiresInHours > 0
      ? new Date(Date.now() + body.expiresInHours * 3600 * 1000).toISOString()
      : null;

  const code = generateSlug(6).toUpperCase();
  const supabase = getSupabaseAdmin();

  const { data: invite, error } = await supabase
    .from("cloud_invites")
    .insert({
      code,
      allowed_email: allowedEmail || null,
      note: body.note?.trim() || null,
      max_uses: maxUses,
      expires_at: expiresAt,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error || !invite) {
    return NextResponse.json(
      { message: error?.message ?? "Failed to create invite" },
      { status: 500 },
    );
  }

  return NextResponse.json({ invite }, { status: 201 });
}
