import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { createThumbnailSignedUrlMap, getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const folderId = searchParams.get("folderId")?.trim() || null;
  const mediaKind = searchParams.get("mediaKind")?.trim() || null;
  const starred = searchParams.get("starred") === "true";
  const trashed = searchParams.get("trashed") === "true";
  const scopeAll =
    searchParams.get("scope") === "all" || searchParams.get("recent") === "true";
  const q = searchParams.get("q")?.trim() || "";

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("cloud_files")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("is_trashed", trashed);

  if (!trashed) {
    if (mediaKind) {
      query = query.eq("media_kind", mediaKind);
    } else if (starred) {
      query = query.eq("is_starred", true);
    } else if (!q && !scopeAll) {
      query = folderId ? query.eq("folder_id", folderId) : query.is("folder_id", null);
    }
  }

  if (q) {
    const safe = q.replace(/[,%]/g, "");
    query = query.ilike("name", `%${safe}%`);
  }

  if (mediaKind === "photo") {
    query = query
      .order("taken_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
  } else {
    query = query
      .order("updated_at", { ascending: false })
      .order("created_at", { ascending: false });
  }

  const { data: files, error } = await query
    .limit(200)
    .returns<
      Array<
        { id: string; folder_id: string | null; thumbnail_path: string | null } & Record<
          string,
          unknown
        >
      >
    >();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  const folderIds = Array.from(
    new Set(
      (files ?? [])
        .map((f) => f.folder_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const folderNameMap = new Map<string, string>();
  if (folderIds.length > 0) {
    const { data: folderRows } = await supabase
      .from("cloud_folders")
      .select("id, name")
      .eq("user_id", auth.user.id)
      .in("id", folderIds)
      .returns<Array<{ id: string; name: string }>>();

    for (const folder of folderRows ?? []) {
      folderNameMap.set(folder.id, folder.name);
    }
  }

  const thumbMap = await createThumbnailSignedUrlMap(
    (files ?? []).map((f) => f.thumbnail_path),
  );

  const enriched = (files ?? []).map((file) => ({
    ...file,
    folder_name: file.folder_id
      ? folderNameMap.get(file.folder_id) ?? "Folder"
      : "Drive Saya",
    thumbnail_url: file.thumbnail_path
      ? thumbMap.get(file.thumbnail_path) ?? null
      : null,
  }));

  return NextResponse.json({ files: enriched });
}
