import { NextResponse } from "next/server";

import { requireAdminUser } from "@/lib/auth";
import { blockStorageHashByObjectId } from "@/lib/moderation";
import {
  decrementStorageRefAndPurgeIfZero,
  permanentlyDeleteFiles,
} from "@/lib/storageCleanup";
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
    blockHash?: boolean;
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
      target_type: "channel_post" | "transfer" | "share_link" | "upload_file";
      target_id: string;
      reported_user_id: string | null;
      file_name: string | null;
    }>();

  if (!report) {
    return NextResponse.json(
      { message: "Laporan tidak ditemukan." },
      { status: 404 },
    );
  }

  const nowIso = new Date().toISOString();

  const shouldBlockHash = body.blockHash !== false;
  const blockReason =
    body.actionNote?.trim() || "Diblokir otomatis saat takedown moderasi admin.";

  if (body.action === "takedown") {
    if (report.target_type === "channel_post") {
      const { data: post } = await supabase
        .from("cloud_channel_posts")
        .select("id, file_name, storage_object_id")
        .eq("id", report.target_id)
        .maybeSingle<{
          id: string;
          file_name: string | null;
          storage_object_id: string | null;
        }>();

      if (post) {
        if (shouldBlockHash && post.storage_object_id) {
          await blockStorageHashByObjectId({
            storageObjectId: post.storage_object_id,
            fileName: post.file_name || report.file_name,
            reason: blockReason,
            adminId: auth.user.id,
          }).catch(() => null);
        }
        await supabase.from("cloud_channel_posts").delete().eq("id", post.id);
        if (post.storage_object_id) {
          await decrementStorageRefAndPurgeIfZero(post.storage_object_id).catch(
            () => null,
          );
        }
      }
    } else if (report.target_type === "upload_file") {
      const { data: fileRow } = await supabase
        .from("cloud_files")
        .select("id, name, current_version_id")
        .eq("id", report.target_id)
        .maybeSingle<{
          id: string;
          name: string;
          current_version_id: string | null;
        }>();

      if (fileRow) {
        if (shouldBlockHash && fileRow.current_version_id) {
          const { data: ver } = await supabase
            .from("cloud_file_versions")
            .select("storage_object_id")
            .eq("id", fileRow.current_version_id)
            .maybeSingle<{ storage_object_id: string }>();
          if (ver?.storage_object_id) {
            await blockStorageHashByObjectId({
              storageObjectId: ver.storage_object_id,
              fileName: fileRow.name || report.file_name,
              reason: blockReason,
              adminId: auth.user.id,
            }).catch(() => null);
          }
        }
        await permanentlyDeleteFiles([fileRow.id]).catch(() => null);
      }
    } else if (report.target_type === "transfer") {
      const { data: transfer } = await supabase
        .from("cloud_user_transfers")
        .select("id, file_name, storage_object_id")
        .eq("id", report.target_id)
        .maybeSingle<{
          id: string;
          file_name: string;
          storage_object_id: string;
        }>();

      if (transfer && shouldBlockHash) {
        await blockStorageHashByObjectId({
          storageObjectId: transfer.storage_object_id,
          fileName: transfer.file_name || report.file_name,
          reason: blockReason,
          adminId: auth.user.id,
        }).catch(() => null);
      }

      await supabase
        .from("cloud_user_transfers")
        .update({ status: "revoked" })
        .eq("id", report.target_id);
    } else if (report.target_type === "share_link") {
      const { data: share } = await supabase
        .from("cloud_share_links")
        .select("id, file_id")
        .eq("id", report.target_id)
        .maybeSingle<{ id: string; file_id: string }>();

      if (share && shouldBlockHash) {
        const { data: fileRow } = await supabase
          .from("cloud_files")
          .select("name, current_version_id")
          .eq("id", share.file_id)
          .maybeSingle<{ name: string; current_version_id: string | null }>();
        if (fileRow?.current_version_id) {
          const { data: ver } = await supabase
            .from("cloud_file_versions")
            .select("storage_object_id")
            .eq("id", fileRow.current_version_id)
            .maybeSingle<{ storage_object_id: string }>();
          if (ver?.storage_object_id) {
            await blockStorageHashByObjectId({
              storageObjectId: ver.storage_object_id,
              fileName: fileRow.name || report.file_name,
              reason: blockReason,
              adminId: auth.user.id,
            }).catch(() => null);
          }
        }
      }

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
