import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { THUMBNAIL_BUCKET_NAME } from "@ofikur-cloud/shared";

let cachedAdmin: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdmin) return cachedAdmin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.",
    );
  }

  cachedAdmin = createClient(url, key, {
    auth: { persistSession: false },
  });
  return cachedAdmin;
}

export async function createThumbnailSignedUrlMap(
  paths: Array<string | null | undefined>,
  expiresInSeconds = 3600,
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(
    new Set(paths.filter((p): p is string => Boolean(p && p.trim()))),
  );
  const map = new Map<string, string>();
  if (uniquePaths.length === 0) return map;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(THUMBNAIL_BUCKET_NAME)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) return map;

  for (const item of data) {
    if (item.path && item.signedUrl) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}
