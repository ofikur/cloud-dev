const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + "=".repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  if (!secret) {
    throw new Error("HMAC secret is required");
  }
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/**
 * Signs a JSON payload with HMAC-SHA256 using Web Crypto so tokens work identically
 * in Node.js (Next.js) and Cloudflare Workers.
 */
export async function signHmacToken<T extends { exp: number }>(
  payload: T,
  secret: string,
): Promise<string> {
  const body = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, textEncoder.encode(body));
  return `${body}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

/**
 * Verifies an HMAC-SHA256 token and enforces its expiration timestamp.
 */
export async function verifyHmacToken<T extends { exp: number }>(
  token: string,
  secret: string,
): Promise<T | null> {
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0) return null;

  const body = token.slice(0, dotIndex);
  const sigPart = token.slice(dotIndex + 1);
  if (!sigPart) return null;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(sigPart);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      textEncoder.encode(body),
    );
    if (!valid) return null;

    const payload = JSON.parse(textDecoder.decode(base64UrlToBytes(body))) as T;
    if (typeof payload.exp !== "number" || Date.now() / 1000 > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
