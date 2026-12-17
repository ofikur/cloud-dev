import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("cloud_invites")
    .delete()
    .eq("id", context.params.id);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
