import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/auth";
import { decrementStorageRefAndPurgeIfZero } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireAdminUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    action?: "takedown" | "dismiss";
    banUser?: boolean;
    banReason?: string;
    actionNote?: string;
  };

  if (body.action !== "takedown" && body.action !== "dismiss") {
    return NextResponse.json(
      { message: "Aksi tidak valid." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: report } = await supabase
    .from("cloud_content_reports")
    .select("*")
    .eq("id", context.params.id)
    .maybeSingle<{
      id: string;
      target_type: "channel_post" | "transfer" | "share_link";
      target_id: string;
      reported_user_id: string | null;
    }>();

  if (!report) {
    return NextResponse.json(
      { message: "Laporan tidak ditemukan." },
      { status: 404 },
    );
  }

  const nowIso = new Date().toISOString();

  if (body.action === "takedown") {
    if (report.target_type === "channel_post") {
      const { data: post } = await supabase
        .from("cloud_channel_posts")
        .select("id, storage_object_id")
        .eq("id", report.target_id)
        .maybeSingle<{ id: string; storage_object_id: string | null }>();

      if (post) {
        await supabase.from("cloud_channel_posts").delete().eq("id", post.id);
        if (post.storage_object_id) {
          await decrementStorageRefAndPurgeIfZero(post.storage_object_id).catch(
            () => null,
          );
        }
      }
    } else if (report.target_type === "transfer") {
      await supabase
        .from("cloud_user_transfers")
        .update({ status: "revoked" })
        .eq("id", report.target_id);
    } else if (report.target_type === "share_link") {
      await supabase
        .from("cloud_share_links")
        .update({ is_revoked: true })
        .eq("id", report.target_id);
    }

    if (
      body.banUser &&
      report.reported_user_id &&
      report.reported_user_id !== auth.user.id
    ) {
      await supabase
        .from("cloud_users")
        .update({
          is_active: false,
          ban_reason:
            body.banReason?.trim() ||
            "Dibanned admin terkait laporan konten sensitif/melanggar ketentuan.",
          banned_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", report.reported_user_id);
    }
  }

  const { data: updated, error } = await supabase
    .from("cloud_content_reports")
    .update({
      status: body.action === "takedown" ? "action_taken" : "dismissed",
      action_note: body.actionNote?.trim() || null,
      resolved_by: auth.user.id,
      resolved_at: nowIso,
    })
    .eq("id", report.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, report: updated });
}
