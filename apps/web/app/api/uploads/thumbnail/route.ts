import { NextResponse } from "next/server";
import { THUMBNAIL_BUCKET_NAME } from "@ofikur-cloud/shared";

import { requireCloudUser } from "@/lib/auth";
import { moderateImageBufferWithOpenAI } from "@/lib/moderation";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const MAX_THUMBNAIL_BYTES = 512 * 1024;

export async function POST(req: Request) {
  const auth = await requireCloudUser();
  if (!auth.ok) return auth.response;

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ message: "Invalid form data" }, { status: 400 });
  }

  const uploadId = String(form.get("uploadId") ?? "").trim();
  const file = form.get("thumbnail");

  if (!uploadId || !(file instanceof File)) {
    return NextResponse.json(
      { message: "uploadId and thumbnail file are required." },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_THUMBNAIL_BYTES) {
    return NextResponse.json(
      { message: "Thumbnail size exceeds 512 KB limit." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: session } = await supabase
    .from("cloud_upload_sessions")
    .select("id, user_id, client_risk_score, is_sensitive_flagged")
    .eq("id", uploadId)
    .eq("user_id", auth.user.id)
    .maybeSingle<{
      id: string;
      user_id: string;
      client_risk_score: number;
      is_sensitive_flagged: boolean;
    }>();

  if (!session) {
    return NextResponse.json(
      { message: "Upload session not found." },
      { status: 404 },
    );
  }

  const objectPath = `${auth.user.id}/${uploadId}.webp`;
  const bytes = await file.arrayBuffer();

  const { error: uploadError } = await supabase.storage
    .from(THUMBNAIL_BUCKET_NAME)
    .upload(objectPath, bytes, {
      contentType: file.type || "image/webp",
      upsert: true,
    });

  if (uploadError) {
    return NextResponse.json(
      { message: `Thumbnail upload failed: ${uploadError.message}` },
      { status: 500 },
    );
  }

  const aiMod = await moderateImageBufferWithOpenAI(
    bytes,
    file.type || "image/webp",
  );

  await supabase
    .from("cloud_upload_sessions")
    .update({
      thumbnail_path: objectPath,
      ...(aiMod?.flagged
        ? {
            is_sensitive_flagged: true,
            client_risk_score: Math.max(Number(session.client_risk_score || 0), 0.99),
          }
        : {}),
    })
    .eq("id", uploadId);

  return NextResponse.json({ ok: true, thumbnailPath: objectPath });
}
