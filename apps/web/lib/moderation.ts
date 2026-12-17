import { ReportCategory } from "@ofikur-cloud/shared";

import { notifyAdminTelegram } from "./notifyAdmin";
import { getSupabaseAdmin } from "./supabaseAdmin";

const DANGEROUS_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "com",
  "scr",
  "pif",
  "vbs",
  "vbe",
  "jse",
  "wsf",
  "wsh",
  "ps1",
  "psm1",
  "msi",
  "msp",
  "hta",
  "apk",
  "dll",
  "sys",
]);

const DANGEROUS_MIMES = new Set([
  "application/x-msdownload",
  "application/x-dosexec",
  "application/x-msdos-program",
  "application/vnd.android.package-archive",
  "application/x-bat",
  "application/x-csh",
]);

const SPOOFED_DOUBLE_EXT_REGEX =
  /\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|webp|gif|txt|zip)\.(exe|bat|cmd|scr|pif|com|vbs|vbe|js|jse|wsf|wsh|ps1|msi|hta|apk|dll)$/i;

const NSFW_KEYWORD_REGEX =
  /\b(bokep|porn|porno|pornhub|xvideos|xnxx|xxx|nsfw|hentai|bugil|telanjang|mesum|ngentot|colmek|memek|kontol|jav|onlyfans|nudes|18plus)\b/i;

const PRIVACY_KEYWORD_REGEX =
  /\b(ktp|npwp|sim|paspor|kartu_keluarga|credit_card|cvv|seed_phrase|private_key|id_rsa|secret_key)\b/i;

export const CLIENT_SKIN_FLAG_THRESHOLD = 0.52;

export interface ContentRiskResult {
  flagged: boolean;
  category: ReportCategory;
  severity: "high" | "medium";
  reasons: string[];
  autoSensitive: boolean;
}

/**
 * Rule-based heuristic content & filename scanner requiring zero external APIs.
 * Evaluates executable/malware indicators, explicit NSFW terms, privacy leak keywords
 * (for shared channels/links), and optional on-device image skin-exposure score.
 */
export function scanContentRisk(input: {
  filename?: string | null;
  mimeType?: string | null;
  message?: string | null;
  clientRiskScore?: number | null;
  context?: "upload" | "channel" | "share";
}): ContentRiskResult {
  const filename = (input.filename ?? "").trim();
  const mimeType = (input.mimeType ?? "").trim().toLowerCase();
  const message = (input.message ?? "").trim();
  const context = input.context ?? "upload";
  const clientRiskScore =
    typeof input.clientRiskScore === "number" && Number.isFinite(input.clientRiskScore)
      ? input.clientRiskScore
      : 0;

  const reasons: string[] = [];
  let category: ReportCategory = "other";
  let severity: "high" | "medium" = "medium";
  let autoSensitive = false;

  // 1. Malware / disguised executable detection
  if (filename && SPOOFED_DOUBLE_EXT_REGEX.test(filename)) {
    reasons.push("Nama file memakai ekstensi ganda tersamar (indikasi malware)");
    category = "malware";
    severity = "high";
    autoSensitive = true;
  } else if (filename) {
    const ext = filename.includes(".")
      ? filename.split(".").pop()?.toLowerCase() ?? ""
      : "";
    if (DANGEROUS_EXTENSIONS.has(ext) || DANGEROUS_MIMES.has(mimeType)) {
      reasons.push(
        `File bertipe eksekusi/berisiko (.${ext || "bin"}) perlu verifikasi keamanan`,
      );
      category = "malware";
      severity = "high";
      autoSensitive = true;
    }
  }

  // Normalize separators for whole-word keyword matching
  const normalizedText = `${filename} ${message}`
    .replace(/[_.\-/\\]+/g, " ")
    .toLowerCase()
    .trim();

  if (normalizedText) {
    const nsfwMatch = normalizedText.match(NSFW_KEYWORD_REGEX);
    if (nsfwMatch) {
      reasons.push(`Kata kunci konten dewasa/sensitif terdeteksi ("${nsfwMatch[1]}")`);
      if (category !== "malware") category = "nsfw";
      severity = "high";
      autoSensitive = true;
    }

    if (context === "channel" || context === "share") {
      const privacyMatch = normalizedText.match(PRIVACY_KEYWORD_REGEX);
      if (privacyMatch) {
        reasons.push(
          `Indikasi dokumen pribadi/kredensial dibagikan ke ruang publik ("${privacyMatch[1]}")`,
        );
        if (category === "other") category = "privacy";
        autoSensitive = true;
      }
    }
  }

  if (clientRiskScore >= CLIENT_SKIN_FLAG_THRESHOLD) {
    reasons.push(
      `Sinyal paparan visual dominan (${Math.round(clientRiskScore * 100)}%) pada pratinjau gambar`,
    );
    if (category === "other") category = "nsfw";
    autoSensitive = true;
  }

  return {
    flagged: reasons.length > 0,
    category,
    severity,
    reasons,
    autoSensitive,
  };
}

/**
 * Optional AI image moderation using OpenAI's omni-moderation-latest API.
 * Activated only when OPENAI_API_KEY is configured in environment variables.
 */
export async function moderateImageBufferWithOpenAI(
  bytes: ArrayBuffer,
  mimeType: string,
): Promise<{
  flagged: boolean;
  category: ReportCategory;
  reasons: string[];
} | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  try {
    const base64 = Buffer.from(bytes).toString("base64");
    const safeMime = mimeType.startsWith("image/") ? mimeType : "image/webp";
    const dataUrl = `data:${safeMime};base64,${base64}`;

    const res = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        model: "omni-moderation-latest",
        input: [{ type: "image_url", image_url: { url: dataUrl } }],
      }),
    });

    if (!res.ok) return null;

    const json = (await res.json()) as {
      results?: Array<{
        flagged?: boolean;
        categories?: Record<string, boolean>;
      }>;
    };

    const result = json.results?.[0];
    if (!result?.flagged) {
      return { flagged: false, category: "other", reasons: [] };
    }

    const activeCats = Object.entries(result.categories ?? {})
      .filter(([, hit]) => Boolean(hit))
      .map(([name]) => name);

    let category: ReportCategory = "other";
    if (activeCats.some((c) => c.startsWith("sexual"))) {
      category = "nsfw";
    } else if (
      activeCats.some((c) => c.startsWith("violence") || c.startsWith("self-harm"))
    ) {
      category = "violence";
    }

    return {
      flagged: true,
      category,
      reasons:
        activeCats.length > 0
          ? [`Deteksi AI Moderation: ${activeCats.join(", ")}`]
          : ["Deteksi AI Moderation: konten berpotensi sensitif"],
    };
  } catch {
    return null;
  }
}

export async function isSha256Blocked(
  sha256Hash: string,
): Promise<{ blocked: boolean; reason: string | null }> {
  const normalized = sha256Hash.trim().toLowerCase();
  if (!normalized) return { blocked: false, reason: null };

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("cloud_blocked_hashes")
    .select("sha256_hash, reason")
    .eq("sha256_hash", normalized)
    .maybeSingle<{ sha256_hash: string; reason: string | null }>();

  return {
    blocked: Boolean(data),
    reason: data?.reason ?? null,
  };
}

export async function blockSha256Hash(input: {
  sha256Hash: string;
  fileName?: string | null;
  reason?: string | null;
  adminId?: string | null;
}): Promise<boolean> {
  const normalized = input.sha256Hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) {
    return false;
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("cloud_blocked_hashes").upsert(
    {
      sha256_hash: normalized,
      file_name: input.fileName?.trim() || null,
      reason: input.reason?.trim() || "Diblokir oleh administrator moderasi.",
      blocked_by: input.adminId ?? null,
    },
    { onConflict: "sha256_hash" },
  );

  return !error;
}

export async function blockStorageHashByObjectId(input: {
  storageObjectId: string;
  fileName?: string | null;
  reason?: string | null;
  adminId?: string | null;
}): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data: obj } = await supabase
    .from("cloud_storage_objects")
    .select("sha256_hash")
    .eq("id", input.storageObjectId)
    .maybeSingle<{ sha256_hash: string }>();

  if (!obj?.sha256_hash) return null;

  const ok = await blockSha256Hash({
    sha256Hash: obj.sha256_hash,
    fileName: input.fileName,
    reason: input.reason,
    adminId: input.adminId,
  });

  return ok ? obj.sha256_hash : null;
}

export async function recordAutoModerationAlert(input: {
  targetType: "channel_post" | "transfer" | "share_link" | "upload_file";
  targetId: string;
  reportedUserId: string | null;
  reportedUserEmail?: string | null;
  category: ReportCategory;
  reasons: string[];
  fileName: string | null;
}): Promise<void> {
  if (input.reasons.length === 0) return;

  const supabase = getSupabaseAdmin();
  const { data: existingOpen } = await supabase
    .from("cloud_content_reports")
    .select("id")
    .eq("target_type", input.targetType)
    .eq("target_id", input.targetId)
    .eq("status", "open")
    .limit(1)
    .maybeSingle<{ id: string }>();

  const details = `Deteksi otomatis: ${input.reasons.join("; ")}`.slice(0, 500);

  if (!existingOpen) {
    await supabase.from("cloud_content_reports").insert({
      reporter_id: null,
      reporter_email: "Sistem Deteksi Otomatis",
      target_type: input.targetType,
      target_id: input.targetId,
      reported_user_id: input.reportedUserId,
      category: input.category,
      details,
      file_name: input.fileName,
    });
  }

  const labelMap: Record<string, string> = {
    upload_file: "Unggahan Drive",
    channel_post: "Kiriman Channel",
    share_link: "Link Berbagi Publik",
    transfer: "Kirim Antar Pengguna",
  };

  await notifyAdminTelegram(
    [
      "🚨 Peringatan Konten Otomatis - CloudODev",
      `Sumber: ${labelMap[input.targetType] ?? input.targetType}`,
      `Kategori: ${input.category.toUpperCase()}`,
      input.fileName ? `File: ${input.fileName}` : null,
      input.reportedUserEmail ? `Pengguna: ${input.reportedUserEmail}` : null,
      `Alasan: ${input.reasons.join("; ")}`,
      "Tinjau segera di menu Admin > Moderasi Sensitif.",
    ]
      .filter(Boolean)
      .join("\n"),
  );
}
