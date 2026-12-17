import { NextResponse } from "next/server";

import { getSessionIdentity, resolveCloudUserByEmail } from "@/lib/auth";
import { notifyAdminTelegram } from "@/lib/notifyAdmin";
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
      if (inserted) {
        void notifyAdminTelegram(
          [
            "🔔 Permintaan Akses Baru - CloudODev",
            `Email: ${identity.email}`,
            identity.name ? `Nama: ${identity.name}` : null,
            "Buka menu Admin > Permintaan Akses untuk ACC atau Tolak.",
          ]
            .filter(Boolean)
            .join("\n"),
        );
      }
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

  const [{ count: pendingTransfers }, adminAlerts] = await Promise.all([
    supabase
      .from("cloud_user_transfers")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", user.id)
      .eq("status", "pending"),
    user.role === "admin"
      ? Promise.all([
          supabase
            .from("cloud_access_requests")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
          supabase
            .from("cloud_content_reports")
            .select("id", { count: "exact", head: true })
            .eq("status", "open"),
        ])
      : Promise.resolve(null),
  ]);

  const adminPendingAlerts = adminAlerts
    ? (adminAlerts[0].count ?? 0) + (adminAlerts[1].count ?? 0)
    : 0;

  return NextResponse.json({
    authenticated: true,
    invited: true,
    identity,
    user,
    pendingTransfers: pendingTransfers ?? 0,
    adminPendingAlerts,
  });
}
