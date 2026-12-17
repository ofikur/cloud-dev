import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { permanentlyDeleteFiles } from "@/lib/storageCleanup";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

async function collectDescendantFolderIds(
  rootFolderId: string,
  userId: string,
): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const collected = [rootFolderId];
  let frontier = [rootFolderId];

  while (frontier.length > 0) {
    const { data: children } = await supabase
      .from("cloud_folders")
      .select("id")
      .eq("user_id", userId)
      .in("parent_id", frontier)
      .returns<Array<{ id: string }>>();

    const nextIds = (children ?? [])
      .map((c) => c.id)
      .filter((id) => !collected.includes(id));
    collected.push(...nextIds);
    frontier = nextIds;
  }

  return collected;
}

export async function PATCH(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    parentId?: string | null;
    isTrashed?: boolean;
  };

  const folderId = context.params.id;
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("cloud_folders")
    .select("*")
    .eq("id", folderId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ message: "Folder not found" }, { status: 404 });
  }

  if (body.parentId !== undefined && body.parentId === folderId) {
    return NextResponse.json(
      { message: "Folder tidak dapat dipindahkan ke dirinya sendiri." },
      { status: 400 },
    );
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.name === "string" && body.name.trim()) {
    updates.name = body.name.trim();
  }
  if (body.parentId !== undefined) {
    updates.parent_id = body.parentId;
  }
  if (typeof body.isTrashed === "boolean") {
    updates.is_trashed = body.isTrashed;
    updates.trashed_at = body.isTrashed ? new Date().toISOString() : null;
  }

  const { data: updated, error } = await supabase
    .from("cloud_folders")
    .update(updates)
    .eq("id", folderId)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  // Cascade soft-trash / restore to nested files & folders
  if (typeof body.isTrashed === "boolean") {
    const allFolderIds = await collectDescendantFolderIds(folderId, auth.user.id);
    const trashedAt = body.isTrashed ? new Date().toISOString() : null;
    await Promise.all([
      supabase
        .from("cloud_folders")
        .update({ is_trashed: body.isTrashed, trashed_at: trashedAt })
        .eq("user_id", auth.user.id)
        .in("id", allFolderIds),
      supabase
        .from("cloud_files")
        .update({ is_trashed: body.isTrashed, trashed_at: trashedAt })
        .eq("user_id", auth.user.id)
        .in("folder_id", allFolderIds),
    ]);
  }

  return NextResponse.json({ folder: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const folderId = context.params.id;
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("cloud_folders")
    .select("id")
    .eq("id", folderId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ message: "Folder not found" }, { status: 404 });
  }

  const allFolderIds = await collectDescendantFolderIds(folderId, auth.user.id);
  const { data: filesInTree } = await supabase
    .from("cloud_files")
    .select("id")
    .eq("user_id", auth.user.id)
    .in("folder_id", allFolderIds)
    .returns<Array<{ id: string }>>();

  if (filesInTree && filesInTree.length > 0) {
    await permanentlyDeleteFiles(filesInTree.map((f) => f.id));
  }

  await supabase
    .from("cloud_folders")
    .delete()
    .eq("id", folderId)
    .eq("user_id", auth.user.id);

  return NextResponse.json({ ok: true });
}
