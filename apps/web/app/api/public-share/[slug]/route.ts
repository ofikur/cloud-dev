import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: { slug: string } },
) {
  const supabase = getSupabaseAdmin();
  const { data: share } = await supabase
    .from("cloud_share_links")
    .select(
      `
      id, slug, password_hash, max_downloads, download_count, allow_preview, expires_at, is_revoked, created_at,
      file:cloud_files(id, name, mime_type, media_kind, size_bytes, is_trashed)
    `,
    )
    .eq("slug", context.params.slug)
    .maybeSingle<{
      id: string;
      slug: string;
      password_hash: string | null;
      max_downloads: number | null;
      download_count: number;
      allow_preview: boolean;
      expires_at: string | null;
      is_revoked: boolean;
      created_at: string;
      file: {
        id: string;
        name: string;
        mime_type: string;
        media_kind: string;
        size_bytes: number;
        is_trashed: boolean;
      } | null;
    }>();

  if (!share || !share.file || share.file.is_trashed || share.is_revoked) {
    return NextResponse.json(
      { message: "Link tidak ditemukan atau sudah dicabut." },
      { status: 404 },
    );
  }

  if (share.expires_at && new Date(share.expires_at) <= new Date()) {
    return NextResponse.json(
      { message: "Link berbagi sudah kedaluwarsa." },
      { status: 410 },
    );
  }

  if (
    share.max_downloads !== null &&
    share.download_count >= share.max_downloads
  ) {
    return NextResponse.json(
      { message: "Batas unduhan link ini sudah habis." },
      { status: 410 },
    );
  }

  return NextResponse.json({
    share: {
      slug: share.slug,
      fileName: share.file.name,
      mimeType: share.file.mime_type,
      mediaKind: share.file.media_kind,
      sizeBytes: share.file.size_bytes,
      requiresPassword: Boolean(share.password_hash),
      allowPreview: share.allow_preview,
      expiresAt: share.expires_at,
      remainingDownloads:
        share.max_downloads !== null
          ? Math.max(0, share.max_downloads - share.download_count)
          : null,
    },
  });
}
