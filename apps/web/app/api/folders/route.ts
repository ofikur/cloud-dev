import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const parentId = searchParams.get("parentId")?.trim() || null;
  const trashed = searchParams.get("trashed") === "true";
  const scopeAll = searchParams.get("scope") === "all";

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("cloud_folders")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("is_trashed", trashed)
    .order(scopeAll ? "updated_at" : "name", { ascending: !scopeAll });

  if (!trashed && !scopeAll) {
    query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
  }

  const { data: folders, error } = await query;
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  // Build breadcrumb path when inside a folder
  const breadcrumbs: Array<{ id: string; name: string }> = [];
  let cursor = parentId;
  let guard = 0;
  while (cursor && guard < 20) {
    guard++;
    const { data: current } = await supabase
      .from("cloud_folders")
      .select("id, name, parent_id")
      .eq("id", cursor)
      .eq("user_id", auth.user.id)
      .maybeSingle<{ id: string; name: string; parent_id: string | null }>();
    if (!current) break;
    breadcrumbs.unshift({ id: current.id, name: current.name });
    cursor = current.parent_id;
  }

  return NextResponse.json({ folders: folders ?? [], breadcrumbs });
}

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    parentId?: string | null;
  };
  const name = body.name?.trim();
  const parentId = body.parentId ?? null;

  if (!name || name.length > 120) {
    return NextResponse.json(
      { message: "Nama folder wajib diisi (maks 120 karakter)." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  if (parentId) {
    const { data: parent } = await supabase
      .from("cloud_folders")
      .select("id")
      .eq("id", parentId)
      .eq("user_id", auth.user.id)
      .eq("is_trashed", false)
      .maybeSingle();

    if (!parent) {
      return NextResponse.json(
        { message: "Folder induk tidak ditemukan." },
        { status: 404 },
      );
    }
  }

  const { data: folder, error } = await supabase
    .from("cloud_folders")
    .insert({
      user_id: auth.user.id,
      parent_id: parentId,
      name,
    })
    .select("*")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json(
      {
        message:
          status === 409 ? "Folder dengan nama tersebut sudah ada." : error.message,
      },
      { status },
    );
  }

  return NextResponse.json({ folder }, { status: 201 });
}
