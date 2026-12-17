import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { AES_GCM_IV_BYTES, AES_GCM_TAG_BYTES } from "@ofikur-cloud/shared";

const DEK_PREFIX = "dek:v1:";

function getMasterSeed(): string {
  const seed =
    process.env.CLOUD_MASTER_KEY?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim() ||
    "";
  if (!seed) {
    throw new Error(
      "Missing CLOUD_MASTER_KEY (or NEXTAUTH_SECRET) for envelope encryption.",
    );
  }
  return seed;
}

function deriveMasterAesKey(): Buffer {
  return createHash("sha256")
    .update(`ofikur-cloud-master-v1:${getMasterSeed()}`)
    .digest();
}

export function generateDekBase64(): string {
  return randomBytes(32).toString("base64url");
}

export function encryptDek(dekBase64: string): string {
  const key = deriveMasterAesKey();
  const iv = randomBytes(AES_GCM_IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(dekBase64, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${DEK_PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptDek(stored: string): string {
  if (!stored.startsWith(DEK_PREFIX)) {
    throw new Error("Unsupported encrypted DEK format.");
  }
  const parts = stored.slice(DEK_PREFIX.length).split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted DEK payload.");
  }

  const iv = Buffer.from(parts[0], "base64url");
  const tag = Buffer.from(parts[1], "base64url");
  const ciphertext = Buffer.from(parts[2], "base64url");

  if (iv.length !== AES_GCM_IV_BYTES || tag.length !== AES_GCM_TAG_BYTES) {
    throw new Error("Invalid DEK cipher metadata.");
  }

  const decipher = createDecipheriv("aes-256-gcm", deriveMasterAesKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
    "utf8",
  );
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("base64url");
  const derived = scryptSync(password, salt, 32).toString("base64url");
  return `scrypt:v1:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 4 || parts[0] !== "scrypt" || parts[1] !== "v1") {
    return false;
  }
  const [, , salt, expectedBase64] = parts;
  const expected = Buffer.from(expectedBase64, "base64url");
  const actual = scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function generateSlug(byteLength = 9): string {
  return randomBytes(byteLength).toString("base64url");
}
