import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { buildBridgeDownloadUrlForStorageObject } from "@/lib/fileDownload";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const inline = searchParams.get("inline") === "true";

  const supabase = getSupabaseAdmin();
  const { data: file } = await supabase
    .from("cloud_files")
    .select("id, user_id, name, mime_type, current_version_id")
    .eq("id", context.params.id)
    .eq("user_id", auth.user.id)
    .maybeSingle<{
      id: string;
      user_id: string;
      name: string;
      mime_type: string;
      current_version_id: string | null;
    }>();

  if (!file || !file.current_version_id) {
    return NextResponse.json({ message: "File not found" }, { status: 404 });
  }

  const { data: version } = await supabase
    .from("cloud_file_versions")
    .select("storage_object_id")
    .eq("id", file.current_version_id)
    .maybeSingle<{ storage_object_id: string }>();

  if (!version) {
    return NextResponse.json({ message: "File version missing" }, { status: 404 });
  }

  try {
    const url = await buildBridgeDownloadUrlForStorageObject({
      storageObjectId: version.storage_object_id,
      filename: file.name,
      mimeType: file.mime_type,
      inline,
    });
    return NextResponse.json({ url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to prepare download";
    return NextResponse.json({ message }, { status: 500 });
  }
}
