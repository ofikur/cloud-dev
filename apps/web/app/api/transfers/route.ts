import { NextResponse } from "next/server";

import { normalizeEmail, requireCloudUser } from "@/lib/auth";
import { createThumbnailSignedUrlMap, getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const box = searchParams.get("box") === "sent" ? "sent" : "inbox";

  const supabase = getSupabaseAdmin();
  const column = box === "sent" ? "sender_id" : "recipient_id";

  const { data: transfers, error } = await supabase
    .from("cloud_user_transfers")
    .select(
      `
      *,
      sender:cloud_users!cloud_user_transfers_sender_id_fkey(id, email, name, avatar_url),
      recipient:cloud_users!cloud_user_transfers_recipient_id_fkey(id, email, name, avatar_url)
    `,
    )
    .eq(column, auth.user.id)
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<
      Array<{ thumbnail_path: string | null } & Record<string, unknown>>
    >();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  const thumbMap = await createThumbnailSignedUrlMap(
    (transfers ?? []).map((t) => t.thumbnail_path),
  );

  const enriched = (transfers ?? []).map((t) => ({
    ...t,
    thumbnail_url: t.thumbnail_path
      ? thumbMap.get(t.thumbnail_path) ?? null
      : null,
  }));

  return NextResponse.json({ transfers: enriched });
}

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    fileId?: string;
    recipientId?: string;
    recipientEmail?: string;
    note?: string;
    expiresInHours?: number | null;
  };

  const fileId = body.fileId?.trim();
  if (!fileId) {
    return NextResponse.json({ message: "fileId wajib diisi." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  const { data: file } = await supabase
    .from("cloud_files")
    .select("id, user_id, name, mime_type, media_kind, size_bytes, thumbnail_path, current_version_id, is_trashed")
    .eq("id", fileId)
    .eq("user_id", auth.user.id)
    .eq("is_trashed", false)
    .maybeSingle<{
      id: string;
      user_id: string;
      name: string;
      mime_type: string;
      media_kind: string;
      size_bytes: number;
      thumbnail_path: string | null;
      current_version_id: string | null;
      is_trashed: boolean;
    }>();

  if (!file || !file.current_version_id) {
    return NextResponse.json({ message: "File tidak ditemukan." }, { status: 404 });
  }

  const { data: version } = await supabase
    .from("cloud_file_versions")
    .select("storage_object_id")
    .eq("id", file.current_version_id)
    .maybeSingle<{ storage_object_id: string }>();

  if (!version) {
    return NextResponse.json({ message: "Versi file tidak tersedia." }, { status: 404 });
  }

  let recipientQuery = supabase
    .from("cloud_users")
    .select("id, email, name, is_active");

  if (body.recipientId?.trim()) {
    recipientQuery = recipientQuery.eq("id", body.recipientId.trim());
  } else if (body.recipientEmail?.trim()) {
    recipientQuery = recipientQuery.eq("email", normalizeEmail(body.recipientEmail));
  } else {
    return NextResponse.json(
      { message: "Penerima wajib dipilih." },
      { status: 400 },
    );
  }

  const { data: recipient } = await recipientQuery.maybeSingle<{
    id: string;
    email: string;
    name: string | null;
    is_active: boolean;
  }>();

  if (!recipient || !recipient.is_active) {
    return NextResponse.json(
      { message: "User penerima tidak ditemukan atau tidak aktif." },
      { status: 404 },
    );
  }

  if (recipient.id === auth.user.id) {
    return NextResponse.json(
      { message: "Tidak dapat mengirim file ke akun sendiri." },
      { status: 400 },
    );
  }

  const expiresAt =
    typeof body.expiresInHours === "number" && body.expiresInHours > 0
      ? new Date(Date.now() + body.expiresInHours * 3600 * 1000).toISOString()
      : null;

  const { data: transfer, error } = await supabase
    .from("cloud_user_transfers")
    .insert({
      sender_id: auth.user.id,
      recipient_id: recipient.id,
      source_file_id: file.id,
      storage_object_id: version.storage_object_id,
      file_name: file.name,
      mime_type: file.mime_type,
      media_kind: file.media_kind,
      size_bytes: file.size_bytes,
      thumbnail_path: file.thumbnail_path,
      note: body.note?.trim() || null,
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error || !transfer) {
    return NextResponse.json(
      { message: error?.message ?? "Gagal mengirim file." },
      { status: 500 },
    );
  }

  return NextResponse.json({ transfer }, { status: 201 });
}
