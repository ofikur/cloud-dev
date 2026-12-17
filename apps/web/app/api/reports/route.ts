import { NextResponse } from "next/server";
import { ReportCategory } from "@ofikur-cloud/shared";

import { getSessionIdentity, resolveCloudUserByEmail } from "@/lib/auth";
import { requireChannelMembership } from "@/lib/channels";
import { notifyAdminTelegram } from "@/lib/notifyAdmin";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

function notifyManualReport(
  sourceLabel: string,
  category: ReportCategory,
  itemLabel: string,
  reporterLabel: string,
  details: string | null,
) {
  void notifyAdminTelegram(
    [
      `🚩 Laporan ${sourceLabel} - CloudODev`,
      `Kategori: ${category.toUpperCase()}`,
      `Item: ${itemLabel}`,
      `Pelapor: ${reporterLabel}`,
      details ? `Catatan: ${details}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

const ALLOWED_CATEGORIES: ReportCategory[] = [
  "nsfw",
  "violence",
  "malware",
  "privacy",
  "copyright",
  "other",
];

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    targetType?: "channel_post" | "transfer" | "share_link";
    targetId?: string;
    shareSlug?: string;
    channelId?: string;
    category?: ReportCategory;
    details?: string;
  };

  const targetType = body.targetType;
  const category = ALLOWED_CATEGORIES.includes(body.category as ReportCategory)
    ? (body.category as ReportCategory)
    : "other";
  const details = body.details?.trim().slice(0, 500) || null;

  if (
    targetType !== "channel_post" &&
    targetType !== "transfer" &&
    targetType !== "share_link"
  ) {
    return NextResponse.json(
      { message: "Tipe target laporan tidak valid." },
      { status: 400 },
    );
  }

  const supabase = getSupabaseAdmin();
  const identity = await getSessionIdentity();
  const cloudUser = identity ? await resolveCloudUserByEmail(identity) : null;

  if (targetType === "share_link") {
    const slug = body.shareSlug?.trim();
    const targetIdParam = body.targetId?.trim();
    if (!slug && !targetIdParam) {
      return NextResponse.json(
        { message: "Identitas link berbagi wajib diisi." },
        { status: 400 },
      );
    }

    let query = supabase
      .from("cloud_share_links")
      .select("id, created_by, file:cloud_files(name)");

    query = slug ? query.eq("slug", slug) : query.eq("id", targetIdParam!);

    const { data: share } = await query.maybeSingle<{
      id: string;
      created_by: string;
      file: { name: string } | null;
    }>();

    if (!share) {
      return NextResponse.json(
        { message: "Link berbagi tidak ditemukan." },
        { status: 404 },
      );
    }

    const { data: report, error } = await supabase
      .from("cloud_content_reports")
      .insert({
        reporter_id: cloudUser?.id ?? null,
        reporter_email: identity?.email ?? null,
        target_type: "share_link",
        target_id: share.id,
        reported_user_id: share.created_by,
        category,
        details,
        file_name: share.file?.name ?? null,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    notifyManualReport(
      "Link Publik",
      category,
      share.file?.name || share.id,
      identity?.email || "Pengunjung Publik",
      details,
    );
    return NextResponse.json({ ok: true, report }, { status: 201 });
  }

  // Channel post & transfer reports require active logged-in CloudODev user
  if (!cloudUser || !cloudUser.is_active) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const targetId = body.targetId?.trim();
  if (!targetId) {
    return NextResponse.json(
      { message: "targetId wajib diisi." },
      { status: 400 },
    );
  }

  if (targetType === "channel_post") {
    const channelId = body.channelId?.trim();
    if (!channelId) {
      return NextResponse.json(
        { message: "channelId wajib diisi." },
        { status: 400 },
      );
    }
    const check = await requireChannelMembership({
      channelId,
      userId: cloudUser.id,
    });
    if (!check.ok) return check.response;

    const { data: post } = await supabase
      .from("cloud_channel_posts")
      .select("id, sender_id, file_name, message")
      .eq("id", targetId)
      .eq("channel_id", channelId)
      .maybeSingle<{
        id: string;
        sender_id: string;
        file_name: string | null;
        message: string | null;
      }>();

    if (!post) {
      return NextResponse.json(
        { message: "Kiriman channel tidak ditemukan." },
        { status: 404 },
      );
    }

    const { data: report, error } = await supabase
      .from("cloud_content_reports")
      .insert({
        reporter_id: cloudUser.id,
        reporter_email: cloudUser.email,
        target_type: "channel_post",
        target_id: post.id,
        reported_user_id: post.sender_id,
        category,
        details,
        file_name: post.file_name || post.message?.slice(0, 80) || "Pesan Channel",
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ message: error.message }, { status: 500 });
    }
    notifyManualReport(
      "Kiriman Channel",
      category,
      post.file_name || post.message?.slice(0, 80) || "Pesan Channel",
      cloudUser.email,
      details,
    );
    return NextResponse.json({ ok: true, report }, { status: 201 });
  }

  // Transfer report
  const { data: transfer } = await supabase
    .from("cloud_user_transfers")
    .select("id, sender_id, recipient_id, file_name")
    .eq("id", targetId)
    .maybeSingle<{
      id: string;
      sender_id: string;
      recipient_id: string;
      file_name: string;
    }>();

  if (
    !transfer ||
    (transfer.sender_id !== cloudUser.id && transfer.recipient_id !== cloudUser.id)
  ) {
    return NextResponse.json(
      { message: "Transfer tidak ditemukan." },
      { status: 404 },
    );
  }

  const { data: report, error } = await supabase
    .from("cloud_content_reports")
    .insert({
      reporter_id: cloudUser.id,
      reporter_email: cloudUser.email,
      target_type: "transfer",
      target_id: transfer.id,
      reported_user_id: transfer.sender_id,
      category,
      details,
      file_name: transfer.file_name,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
  notifyManualReport(
    "Transfer File",
    category,
    transfer.file_name,
    cloudUser.email,
    details,
  );
  return NextResponse.json({ ok: true, report }, { status: 201 });
}
