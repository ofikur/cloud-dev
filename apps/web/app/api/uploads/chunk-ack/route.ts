import { NextResponse } from "next/server";
import { ChunkAckPayload, verifyHmacToken } from "@ofikur-cloud/shared";

import { requireCloudUser } from "@/lib/auth";
import { getBridgeSharedSecret } from "@/lib/bridgeClient";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { receipt?: string };
  const receipt = body.receipt?.trim();
  if (!receipt) {
    return NextResponse.json({ message: "Missing chunk receipt" }, { status: 400 });
  }

  const ack = await verifyHmacToken<ChunkAckPayload>(
    receipt,
    getBridgeSharedSecret(),
  );
  if (!ack || ack.userId !== auth.user.id) {
    return NextResponse.json({ message: "Invalid chunk receipt" }, { status: 403 });
  }

  const supabase = getSupabaseAdmin();
  const { data: session } = await supabase
    .from("cloud_upload_sessions")
    .select("id, user_id, status")
    .eq("id", ack.uploadId)
    .eq("user_id", auth.user.id)
    .maybeSingle<{ id: string; user_id: string; status: string }>();

  if (!session || session.status !== "pending") {
    return NextResponse.json(
      { message: "Upload session is no longer active." },
      { status: 409 },
    );
  }

  const { error } = await supabase.from("cloud_upload_chunks").upsert(
    {
      upload_id: ack.uploadId,
      chunk_index: ack.chunkIndex,
      channel_index: ack.channelIndex,
      bot_index: ack.botIndex,
      telegram_message_id: ack.telegramMessageId,
      telegram_file_id: ack.telegramFileId,
      telegram_file_unique_id: ack.telegramFileUniqueId,
      iv_base64: ack.ivBase64,
      plain_size: ack.plainSize,
      encrypted_size: ack.encryptedSize,
    },
    { onConflict: "upload_id,chunk_index" },
  );

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, chunkIndex: ack.chunkIndex });
}
