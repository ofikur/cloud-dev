import { NextResponse } from "next/server";

import { getSessionIdentity, resolveCloudUserByEmail } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const identity = await getSessionIdentity();
  if (!identity) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const existingUser = await resolveCloudUserByEmail(identity);
  if (existingUser) {
    if (!existingUser.is_active) {
      return NextResponse.json(
        { message: "Akun Anda dibanned oleh admin." },
        { status: 403 },
      );
    }
    return NextResponse.json({ alreadyActive: true, user: existingUser });
  }

  const body = (await req.json().catch(() => ({}))) as { reason?: string };
  const reason = body.reason?.trim().slice(0, 400) || null;
  const nowIso = new Date().toISOString();

  const supabase = getSupabaseAdmin();
  const { data: existingReq } = await supabase
    .from("cloud_access_requests")
    .select("id, status")
    .eq("email", identity.email)
    .maybeSingle<{ id: string; status: "pending" | "approved" | "rejected" }>();

  let requestRow: Record<string, unknown> | null = null;
  if (!existingReq) {
    const { data, error } = await supabase
      .from("cloud_access_requests")
      .insert({
        email: identity.email,
        name: identity.name,
        avatar_url: identity.avatarUrl,
        reason,
        status: "pending",
      })
      .select("*")
      .single();
    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    requestRow = data;
  } else {
    const { data, error } = await supabase
      .from("cloud_access_requests")
      .update({
        name: identity.name,
        avatar_url: identity.avatarUrl,
        reason,
        status: "pending",
        admin_note: null,
        updated_at: nowIso,
      })
      .eq("id", existingReq.id)
      .select("*")
      .single();
    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    requestRow = data;
  }

  return NextResponse.json({ ok: true, accessRequest: requestRow });
}
