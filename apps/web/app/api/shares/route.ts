import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { generateSlug, hashPassword } from "@/lib/crypto";
import { recordAutoModerationAlert, scanContentRisk } from "@/lib/moderation";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const fileId = searchParams.get("fileId")?.trim() || null;

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("cloud_share_links")
    .select(
      "id, file_id, slug, max_downloads, download_count, allow_preview, strip_exif, expires_at, is_revoked, created_at, password_hash, file:cloud_files(id, name, mime_type, size_bytes)",
    )
    .eq("created_by", auth.user.id)
    .order("created_at", { ascending: false });

  if (fileId) {
    query = query.eq("file_id", fileId);
  }

  const { data, error } = await query
    .limit(100)
    .returns<Array<{ password_hash: string | null } & Record<string, unknown>>>();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  const shares = (data ?? []).map(({ password_hash, ...rest }) => ({
    ...rest,
    hasPassword: Boolean(password_hash),
  }));

  return NextResponse.json({ shares });
}

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    fileId?: string;
    password?: string;
    maxDownloads?: number | null;
    allowPreview?: boolean;
    stripExif?: boolean;
    expiresInHours?: number | null;
  };

  const fileId = body.fileId?.trim();
  if (!fileId) {
    return NextResponse.json({ message: "fileId wajib diisi." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: file } = await supabase
    .from("cloud_files")
    .select("id, name, mime_type, is_sensitive")
    .eq("id", fileId)
    .eq("user_id", auth.user.id)
    .eq("is_trashed", false)
    .maybeSingle<{
      id: string;
      name: string;
      mime_type: string;
      is_sensitive: boolean;
    }>();

  if (!file) {
    return NextResponse.json({ message: "File tidak ditemukan." }, { status: 404 });
  }

  const passwordHash =
    body.password && body.password.trim()
      ? hashPassword(body.password.trim())
      : null;

  const maxDownloads =
    typeof body.maxDownloads === "number" && body.maxDownloads > 0
      ? Math.floor(body.maxDownloads)
      : null;

  const expiresAt =
    typeof body.expiresInHours === "number" && body.expiresInHours > 0
      ? new Date(Date.now() + body.expiresInHours * 3600 * 1000).toISOString()
      : null;

  const slug = generateSlug(8);

  const { data: created, error } = await supabase
    .from("cloud_share_links")
    .insert({
      file_id: fileId,
      created_by: auth.user.id,
      slug,
      password_hash: passwordHash,
      max_downloads: maxDownloads,
      allow_preview: body.allowPreview ?? true,
      strip_exif: body.stripExif ?? true,
      expires_at: expiresAt,
    })
    .select(
      "id, file_id, slug, max_downloads, download_count, allow_preview, strip_exif, expires_at, is_revoked, created_at",
    )
    .single();

  if (error || !created) {
    return NextResponse.json(
      { message: error?.message ?? "Gagal membuat share link." },
      { status: 500 },
    );
  }

  const riskCheck = scanContentRisk({
    filename: file.name,
    mimeType: file.mime_type,
    context: "share",
  });
  if (riskCheck.flagged || file.is_sensitive) {
    void recordAutoModerationAlert({
      targetType: "share_link",
      targetId: created.id,
      reportedUserId: auth.user.id,
      reportedUserEmail: auth.user.email,
      category: riskCheck.flagged ? riskCheck.category : "nsfw",
      reasons:
        riskCheck.reasons.length > 0
          ? riskCheck.reasons
          : ["File yang ditandai sensitif dibagikan melalui link publik"],
      fileName: file.name,
    });
  }

  return NextResponse.json(
    {
      share: {
        ...created,
        hasPassword: Boolean(passwordHash),
      },
    },
    { status: 201 },
  );
}
