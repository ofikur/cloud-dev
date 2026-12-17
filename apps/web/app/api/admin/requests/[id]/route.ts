import { NextResponse } from "next/server";
import { CloudUser, DEFAULT_USER_QUOTA_BYTES } from "@ofikur-cloud/shared";

import { normalizeEmail, requireAdminUser } from "@/lib/auth";
import { claimPendingEmailChannelInvites } from "@/lib/channels";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    action?: "approve" | "reject";
    quotaGb?: number;
    adminNote?: string;
  };

  if (body.action !== "approve" && body.action !== "reject") {
    return NextResponse.json(
      { message: "Aksi wajib diisi (approve atau reject)." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: requestRow } = await supabase
    .from("cloud_access_requests")
    .select("*")
    .eq("id", context.params.id)
    .maybeSingle<{
      id: string;
      email: string;
      name: string | null;
      avatar_url: string | null;
    }>();

  if (!requestRow) {
    return NextResponse.json(
      { message: "Permintaan akses tidak ditemukan." },
      { status: 404 },
    );
  }

  const nowIso = new Date().toISOString();
  const email = normalizeEmail(requestRow.email);
  const adminNote = body.adminNote?.trim() || null;

  if (body.action === "reject") {
    const { data: updated, error } = await supabase
      .from("cloud_access_requests")
      .update({
        status: "rejected",
        admin_note: adminNote,
        reviewed_by: auth.user.id,
        reviewed_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", requestRow.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, request: updated });
  }

  // Approve: upsert/provision active cloud user
  const quotaBytes =
    typeof body.quotaGb === "number" && body.quotaGb > 0
      ? Math.floor(body.quotaGb * 1024 * 1024 * 1024)
      : DEFAULT_USER_QUOTA_BYTES;

  const { data: existingUser } = await supabase
    .from("cloud_users")
    .select("*")
    .eq("email", email)
    .maybeSingle<CloudUser>();

  let userRecord: CloudUser;

  if (existingUser) {
    const { data: reactivated, error: upErr } = await supabase
      .from("cloud_users")
      .update({
        is_active: true,
        ban_reason: null,
        banned_at: null,
        updated_at: nowIso,
      })
      .eq("id", existingUser.id)
      .select("*")
      .single<CloudUser>();

    if (upErr || !reactivated) {
      return NextResponse.json(
        { message: upErr?.message ?? "Gagal mengaktifkan pengguna." },
        { status: 500 },
      );
    }
    userRecord = reactivated;
  } else {
    const { data: created, error: insErr } = await supabase
      .from("cloud_users")
      .insert({
        email,
        name: requestRow.name,
        avatar_url: requestRow.avatar_url,
        role: "member",
        quota_bytes: quotaBytes,
        is_active: true,
      })
      .select("*")
      .single<CloudUser>();

    if (insErr || !created) {
      return NextResponse.json(
        { message: insErr?.message ?? "Gagal membuat akun pengguna." },
        { status: 500 },
      );
    }
    userRecord = created;
  }

  await claimPendingEmailChannelInvites(userRecord.id, userRecord.email).catch(
    () => 0,
  );

  const { data: updatedReq } = await supabase
    .from("cloud_access_requests")
    .update({
      status: "approved",
      admin_note: adminNote,
      reviewed_by: auth.user.id,
      reviewed_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", requestRow.id)
    .select("*")
    .single();

  return NextResponse.json({
    ok: true,
    user: userRecord,
    request: updatedReq,
  });
}
