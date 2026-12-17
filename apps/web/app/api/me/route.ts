import { NextResponse } from "next/server";

import { getSessionIdentity, resolveCloudUserByEmail } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getSessionIdentity();
  if (!identity) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }

  const user = await resolveCloudUserByEmail(identity);
  const supabase = getSupabaseAdmin();

  if (!user) {
    // Automatically record/refresh an access request whenever an uninvited Google user logs in
    const { data: existingReq } = await supabase
      .from("cloud_access_requests")
      .select("*")
      .eq("email", identity.email)
      .maybeSingle<{
        id: string;
        email: string;
        name: string | null;
        avatar_url: string | null;
        reason: string | null;
        status: "pending" | "approved" | "rejected";
        admin_note: string | null;
        created_at: string;
      }>();

    let accessRequest = existingReq;
    if (!existingReq) {
      const { data: inserted } = await supabase
        .from("cloud_access_requests")
        .insert({
          email: identity.email,
          name: identity.name,
          avatar_url: identity.avatarUrl,
          status: "pending",
        })
        .select("*")
        .maybeSingle<typeof existingReq>();
      accessRequest = inserted ?? null;
    } else if (
      existingReq.status === "pending" &&
      (existingReq.name !== identity.name || existingReq.avatar_url !== identity.avatarUrl)
    ) {
      const { data: updated } = await supabase
        .from("cloud_access_requests")
        .update({
          name: identity.name ?? existingReq.name,
          avatar_url: identity.avatarUrl ?? existingReq.avatar_url,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingReq.id)
        .select("*")
        .maybeSingle<typeof existingReq>();
      if (updated) accessRequest = updated;
    }

    return NextResponse.json({
      authenticated: true,
      invited: false,
      identity,
      user: null,
      accessRequest,
    });
  }

  const { count: pendingTransfers } = await supabase
    .from("cloud_user_transfers")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", user.id)
    .eq("status", "pending");

  return NextResponse.json({
    authenticated: true,
    invited: true,
    identity,
    user,
    pendingTransfers: pendingTransfers ?? 0,
  });
}
