import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin();
  const { data: requests, error } = await supabase
    .from("cloud_access_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ requests: requests ?? [] });
}
