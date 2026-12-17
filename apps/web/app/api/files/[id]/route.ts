import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { permanentlyDeleteFiles } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    folderId?: string | null;
    isStarred?: boolean;
    isTrashed?: boolean;
  };

  const fileId = context.params.id;
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("cloud_files")
    .select("*")
    .eq("id", fileId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ message: "File not found" }, { status: 404 });
  }

  if (body.folderId !== undefined && body.folderId !== null) {
    const { data: folder } = await supabase
      .from("cloud_folders")
      .select("id")
      .eq("id", body.folderId)
      .eq("user_id", auth.user.id)
      .eq("is_trashed", false)
      .maybeSingle();

    if (!folder) {
      return NextResponse.json(
        { message: "Folder tujuan tidak ditemukan." },
        { status: 404 },
      );
    }
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.name === "string" && body.name.trim()) {
    updates.name = body.name.trim();
  }
  if (body.folderId !== undefined) {
    updates.folder_id = body.folderId;
  }
  if (typeof body.isStarred === "boolean") {
    updates.is_starred = body.isStarred;
  }
  if (typeof body.isTrashed === "boolean") {
    updates.is_trashed = body.isTrashed;
    updates.trashed_at = body.isTrashed ? new Date().toISOString() : null;
  }

  const { data: updated, error } = await supabase
    .from("cloud_files")
    .update(updates)
    .eq("id", fileId)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ file: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("cloud_files")
    .select("id")
    .eq("id", context.params.id)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ message: "File not found" }, { status: 404 });
  }

  await permanentlyDeleteFiles([context.params.id]);
  return NextResponse.json({ ok: true });
}
