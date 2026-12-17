import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    quotaBytes?: number;
    isActive?: boolean;
  };

  if (context.params.id === auth.user.id && body.isActive === false) {
    return NextResponse.json(
      { message: "Admin tidak dapat menonaktifkan akun sendiri." },
      { status: 400 },
    );
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.quotaBytes === "number" && body.quotaBytes > 0) {
    updates.quota_bytes = Math.floor(body.quotaBytes);
  }
  if (typeof body.isActive === "boolean") {
    updates.is_active = body.isActive;
    if (body.isActive === false) {
      updates.ban_reason =
        (typeof (body as { banReason?: string }).banReason === "string"
          ? (body as { banReason?: string }).banReason?.trim()
          : null) || "Akun dibanned oleh admin.";
      updates.banned_at = new Date().toISOString();
    } else {
      updates.ban_reason = null;
      updates.banned_at = null;
    }
  }

  const supabase = getSupabaseAdmin();
  const { data: user, error } = await supabase
    .from("cloud_users")
    .update(updates)
    .eq("id", context.params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ user });
}
