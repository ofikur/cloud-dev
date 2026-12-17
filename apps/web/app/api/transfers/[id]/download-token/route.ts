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
  const { data: transfer } = await supabase
    .from("cloud_user_transfers")
    .select("*")
    .eq("id", context.params.id)
    .maybeSingle<{
      id: string;
      sender_id: string;
      recipient_id: string;
      storage_object_id: string;
      file_name: string;
      mime_type: string;
      status: string;
      expires_at: string | null;
    }>();

  if (
    !transfer ||
    (transfer.sender_id !== auth.user.id && transfer.recipient_id !== auth.user.id)
  ) {
    return NextResponse.json({ message: "Transfer not found" }, { status: 404 });
  }

  if (transfer.status === "revoked" || transfer.status === "expired") {
    return NextResponse.json(
      { message: "Transfer sudah tidak aktif." },
      { status: 410 },
    );
  }

  if (transfer.expires_at && new Date(transfer.expires_at) <= new Date()) {
    return NextResponse.json(
      { message: "Transfer sudah kedaluwarsa." },
      { status: 410 },
    );
  }

  try {
    const url = await buildBridgeDownloadUrlForStorageObject({
      storageObjectId: transfer.storage_object_id,
      filename: transfer.file_name,
      mimeType: transfer.mime_type,
      inline,
    });
    return NextResponse.json({ url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to prepare download";
    return NextResponse.json({ message }, { status: 500 });
  }
}
