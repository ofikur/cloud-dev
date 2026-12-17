export interface BridgeEnv {
  BRIDGE_SHARED_SECRET: string;
  TELEGRAM_BOT_TOKENS: string;
  TELEGRAM_CHANNEL_IDS: string;
  ALLOWED_ORIGINS?: string;
}

function parseListEnv(raw: string | undefined, label: string): string[] {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    throw new Error(`${label} secret is not configured on the bridge worker.`);
  }

  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error(`${label} must be a non-empty JSON string array.`);
    }
    return parsed.map((item) => String(item).trim()).filter(Boolean);
  }

  return trimmed
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getTelegramBots(env: BridgeEnv): string[] {
  return parseListEnv(env.TELEGRAM_BOT_TOKENS, "TELEGRAM_BOT_TOKENS");
}

export function getTelegramChannels(env: BridgeEnv): string[] {
  return parseListEnv(env.TELEGRAM_CHANNEL_IDS, "TELEGRAM_CHANNEL_IDS");
}

export function getAllowedOrigins(env: BridgeEnv): string[] {
  const raw = env.ALLOWED_ORIGINS ?? "http://localhost:3000,https://cloud.ofikur.dev";
  return raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}
