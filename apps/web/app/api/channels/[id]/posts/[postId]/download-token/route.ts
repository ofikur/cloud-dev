import { NextResponse } from "next/server";

import { requireCloudUser } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { buildBridgeDownloadUrlForStorageObject } from "@/lib/fileDownload";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: { id: string; postId: string } },
) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const check = await requireChannelMembership({
    channelId: context.params.id,
    userId: auth.user.id,
    userRole: auth.user.role,
    allowGlobalAdmin: true,
  });
  if (!check.ok) return check.response;

  const { searchParams } = new URL(req.url);
  const inline = searchParams.get("inline") === "true";

  const supabase = getSupabaseAdmin();
  const { data: post } = await supabase
    .from("cloud_channel_posts")
    .select("id, storage_object_id, file_name, mime_type")
    .eq("id", context.params.postId)
    .eq("channel_id", check.channel.id)
    .maybeSingle<{
      id: string;
      storage_object_id: string | null;
      file_name: string | null;
      mime_type: string | null;
    }>();

  if (!post || !post.storage_object_id) {
    return NextResponse.json(
      { message: "File tidak ditemukan pada pesan channel ini." },
      { status: 404 },
    );
  }

  try {
    const url = await buildBridgeDownloadUrlForStorageObject({
      storageObjectId: post.storage_object_id,
      filename: post.file_name || "file",
      mimeType: post.mime_type || "application/octet-stream",
      inline,
    });
    return NextResponse.json({ url });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyiapkan tautan unduhan.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
