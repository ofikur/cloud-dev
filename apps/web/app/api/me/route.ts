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
  if (!user) {
    return NextResponse.json({
      authenticated: true,
      invited: false,
      identity,
      user: null,
    });
  }

  const supabase = getSupabaseAdmin();
  const { count: pendingTransfers } = await supabase
    .from("cloud_user_transfers")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", user.id)
    .eq("status", "pending");

  return NextResponse.json({
    authenticated: true,
    invited: true,
    user,
    pendingTransfers: pendingTransfers ?? 0,
  });
}
