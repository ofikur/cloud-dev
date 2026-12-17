import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q")?.trim() ?? "";

  const supabase = getSupabaseAdmin();
  let builder = supabase
    .from("cloud_users")
    .select("id, email, name, avatar_url")
    .eq("is_active", true)
    .neq("id", auth.user.id)
    .order("name", { ascending: true })
    .limit(20);

  if (query) {
    const safe = query.replace(/[,%]/g, "");
    builder = builder.or(`email.ilike.%${safe}%,name.ilike.%${safe}%`);
  }

  const { data, error } = await builder;
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ users: data ?? [] });
}
