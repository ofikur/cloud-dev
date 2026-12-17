import {
  AES_GCM_IV_BYTES,
  base64UrlToBytes,
  bytesToBase64Url,
} from "@ofikur-cloud/shared";

function toExactArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

async function importAesKey(
  dekBase64: string,
  usage: Array<"encrypt" | "decrypt">,
): Promise<CryptoKey> {
  const keyBytes = base64UrlToBytes(dekBase64);
  if (keyBytes.byteLength !== 32) {
    throw new Error("Invalid DEK length; expected 256-bit key.");
  }
  return crypto.subtle.importKey(
    "raw",
    toExactArrayBuffer(keyBytes),
    { name: "AES-GCM" },
    false,
    usage,
  );
}

export async function encryptChunkAesGcm(
  plainBytes: ArrayBuffer,
  dekBase64: string,
): Promise<{ encryptedBytes: Uint8Array; ivBase64: string }> {
  const iv = new Uint8Array(AES_GCM_IV_BYTES);
  crypto.getRandomValues(iv);

  const key = await importAesKey(dekBase64, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toExactArrayBuffer(iv) },
    key,
    plainBytes,
  );

  return {
    encryptedBytes: new Uint8Array(ciphertext),
    ivBase64: bytesToBase64Url(iv),
  };
}

export async function decryptChunkAesGcm(
  encryptedBytes: ArrayBuffer,
  dekBase64: string,
  ivBase64: string,
): Promise<Uint8Array> {
  const iv = base64UrlToBytes(ivBase64);
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error("Invalid chunk IV length.");
  }

  const key = await importAesKey(dekBase64, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toExactArrayBuffer(iv) },
    key,
    encryptedBytes,
  );

  return new Uint8Array(plaintext);
}
