import { NextResponse } from "next/server";

import { verifyPassword } from "@/lib/crypto";
import { buildBridgeDownloadUrlForStorageObject } from "@/lib/fileDownload";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: { slug: string } },
) {
  const body = (await req.json().catch(() => ({}))) as {
    password?: string;
    inline?: boolean;
  };

  const supabase = getSupabaseAdmin();
  const { data: share } = await supabase
    .from("cloud_share_links")
    .select(
      `
      id, password_hash, max_downloads, download_count, allow_preview, expires_at, is_revoked,
      file:cloud_files(id, name, mime_type, current_version_id, is_trashed)
    `,
    )
    .eq("slug", context.params.slug)
    .maybeSingle<{
      id: string;
      password_hash: string | null;
      max_downloads: number | null;
      download_count: number;
      allow_preview: boolean;
      expires_at: string | null;
      is_revoked: boolean;
      file: {
        id: string;
        name: string;
        mime_type: string;
        current_version_id: string | null;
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

  if (share.password_hash) {
    const provided = body.password?.trim() ?? "";
    if (!provided || !verifyPassword(provided, share.password_hash)) {
      return NextResponse.json(
        { message: "Password link salah." },
        { status: 403 },
      );
    }
  }

  const { data: consumed } = await supabase.rpc(
    "cloud_try_consume_share_download",
    {
      target_share_id: share.id,
    },
  );

  if (!consumed) {
    return NextResponse.json(
      { message: "Batas unduhan link ini sudah habis." },
      { status: 410 },
    );
  }

  if (!share.file.current_version_id) {
    return NextResponse.json({ message: "Versi file tidak ditemukan." }, { status: 404 });
  }

  const { data: version } = await supabase
    .from("cloud_file_versions")
    .select("storage_object_id")
    .eq("id", share.file.current_version_id)
    .maybeSingle<{ storage_object_id: string }>();

  if (!version) {
    return NextResponse.json({ message: "Objek file tidak ditemukan." }, { status: 404 });
  }

  const inline = Boolean(body.inline && share.allow_preview);

  try {
    const url = await buildBridgeDownloadUrlForStorageObject({
      storageObjectId: version.storage_object_id,
      filename: share.file.name,
      mimeType: share.file.mime_type,
      inline,
    });
    return NextResponse.json({ url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyiapkan unduhan";
    return NextResponse.json({ message }, { status: 500 });
  }
}
