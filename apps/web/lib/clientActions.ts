"use client";

import { toast } from "./toastStore";

export async function downloadFromTokenEndpoint(
  endpoint: string,
  startingMessage = "Mengunduh file...",
): Promise<boolean> {
  try {
    const res = await fetch(endpoint, { cache: "no-store" });
    const json = (await res.json().catch(() => ({}))) as {
      url?: string;
      message?: string;
    };
    if (!res.ok || !json.url) {
      toast.error(json.message ?? "Gagal memulai unduhan.");
      return false;
    }
    toast.info(startingMessage);
    window.location.assign(json.url);
    return true;
  } catch {
    toast.error("Gagal terhubung untuk mengunduh file.");
    return false;
  }
}

export async function mutateWithToast(
  url: string,
  init: RequestInit,
  successMessage: string,
  errorFallback: string,
): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, init);
    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok) {
      const msg =
        typeof data.message === "string" && data.message.trim()
          ? data.message
          : errorFallback;
      toast.error(msg);
      return { ok: false, data };
    }
    toast.success(successMessage);
    return { ok: true, data };
  } catch {
    toast.error(errorFallback);
    return { ok: false, data: {} };
  }
}

export async function copyToClipboardWithToast(
  text: string,
  successMessage = "Tautan disalin ke clipboard.",
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
    return true;
  } catch {
    toast.error("Gagal menyalin ke clipboard.");
    return false;
  }
}
