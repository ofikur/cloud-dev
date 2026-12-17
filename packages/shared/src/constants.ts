/**
 * Plaintext chunk size sent to the Telegram bridge (16 MiB).
 * Encrypted AES-256-GCM payload adds 16 bytes auth tag, keeping each Telegram
 * document well below the 20 MB public Bot API getFile download limit.
 */
export const CHUNK_SIZE_BYTES = 16 * 1024 * 1024;

/** Maximum concurrent chunk uploads per file from the browser to protect Telegram rate limits. */
export const UPLOAD_CONCURRENCY = 2;

/** Default storage quota assigned to newly invited users (20 GiB). */
export const DEFAULT_USER_QUOTA_BYTES = 20 * 1024 * 1024 * 1024;

/** Retention duration in days before trashed files are purged permanently. */
export const TRASH_RETENTION_DAYS = 30;

/** Upload sessions expire if unfinished after 24 hours. */
export const UPLOAD_SESSION_TTL_HOURS = 24;

/** Signed upload token lifetime in seconds (30 minutes). */
export const UPLOAD_TOKEN_TTL_SECONDS = 30 * 60;

/** Signed download/preview token lifetime in seconds (10 minutes). */
export const DOWNLOAD_TOKEN_TTL_SECONDS = 10 * 60;

/** AES-256-GCM nonce length in bytes. */
export const AES_GCM_IV_BYTES = 12;

/** AES-256-GCM authentication tag length in bytes. */
export const AES_GCM_TAG_BYTES = 16;

/** Supabase Storage private bucket name used for image thumbnails. */
export const THUMBNAIL_BUCKET_NAME = "cloud-thumbnails";

/** MIME types that must never render inline to prevent Stored XSS on cloud domains. */
export const UNSAFE_INLINE_MIMES = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "text/xml",
  "application/xml",
]);

/** File extensions forced to download as attachments even if MIME detection varies. */
export const UNSAFE_INLINE_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".xhtml",
  ".svg",
  ".svgz",
  ".js",
  ".mjs",
  ".cjs",
  ".xml",
]);

export function isUnsafeInlineFile(filename: string, mimeType: string): boolean {
  const normalizedMime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (UNSAFE_INLINE_MIMES.has(normalizedMime)) return true;

  const lowerName = filename.toLowerCase();
  for (const ext of UNSAFE_INLINE_EXTENSIONS) {
    if (lowerName.endsWith(ext)) return true;
  }
  return false;
}

export function inferMediaKind(mimeType: string, filename: string): "photo" | "video" | "audio" | "document" | "other" {
  const mime = mimeType.toLowerCase();
  const lower = filename.toLowerCase();

  if (mime.startsWith("image/") && !mime.includes("svg")) return "photo";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";

  if (
    mime === "application/pdf" ||
    mime.startsWith("text/") ||
    mime.includes("word") ||
    mime.includes("spreadsheet") ||
    mime.includes("presentation") ||
    mime.includes("opendocument") ||
    mime === "application/json" ||
    /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|md|csv|json|ts|tsx|js|py|sql)$/i.test(lower)
  ) {
    return "document";
  }

  return "other";
}
