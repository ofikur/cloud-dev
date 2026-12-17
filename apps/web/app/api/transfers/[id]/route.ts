import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin();
  const { data: transfer } = await supabase
    .from("cloud_user_transfers")
    .select("id, sender_id, recipient_id")
    .eq("id", context.params.id)
    .maybeSingle<{ id: string; sender_id: string; recipient_id: string }>();

  if (
    !transfer ||
    (transfer.sender_id !== auth.user.id && transfer.recipient_id !== auth.user.id)
  ) {
    return NextResponse.json({ message: "Transfer not found" }, { status: 404 });
  }

  const nextStatus =
    transfer.sender_id === auth.user.id ? "revoked" : "expired";

  const { error } = await supabase
    .from("cloud_user_transfers")
    .update({ status: nextStatus })
    .eq("id", transfer.id);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
