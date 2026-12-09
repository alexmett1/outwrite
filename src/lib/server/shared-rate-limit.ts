// Shared rate limiting backed by Upstash Redis (REST API, called with fetch;
// no SDK). Counts live in Redis, so limits hold across serverless instances
// and cold starts. When Upstash isn't configured, or can't be reached, the
// in-memory limiter in rate-limit.ts is used instead.

import { checkRateLimit, type RateLimitResult } from "./rate-limit";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const TIMEOUT_MS = 2_000;
const PREFIX = "outwrite:rl";

// Checks every window first and increments them only if all have room, in one
// atomic step. Fixed windows: the expiry is set when a window's first request
// is counted. Returns {0, 0} when allowed, or {index of the full window, ms left}.
const SCRIPT = `
for i = 1, #KEYS do
  local count = tonumber(redis.call('GET', KEYS[i]) or '0')
  if count >= tonumber(ARGV[i]) then
    return {i, redis.call('PTTL', KEYS[i])}
  end
end
for i = 1, #KEYS do
  if redis.call('INCR', KEYS[i]) == 1 then
    redis.call('PEXPIRE', KEYS[i], ARGV[#KEYS + i])
  end
end
return {0, 0}`;

export interface Limits {
  perMinute: number;
  perDay: number;
  globalPerDay: number;
}

export interface UpstashConfig {
  url: string;
  token: string;
}

/**
 * Reads Upstash credentials. Accepts Upstash's own variable names and the ones
 * the Vercel Marketplace integration sets.
 */
export function getUpstashConfig(): UpstashConfig | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)?.trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN)?.trim();
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

/**
 * Visitor identifiers (IP addresses) are hashed with a keyed HMAC-SHA-256, so raw
 * IPs are never stored and the stored keys can't be reversed by hashing every
 * IPv4 address. The key is RATE_LIMIT_HASH_SECRET when set, otherwise the
 * Upstash token, which is already a server-only secret wherever this runs.
 */
export async function hashClient(clientKey: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const bytes = await crypto.subtle.sign("HMAC", key, enc.encode(clientKey));
  return Array.from(new Uint8Array(bytes).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

function hashSecret(config: UpstashConfig): string {
  return process.env.RATE_LIMIT_HASH_SECRET?.trim() || config.token;
}

async function checkUpstash(config: UpstashConfig, clientKey: string, limits: Limits): Promise<RateLimitResult> {
  const id = await hashClient(clientKey, hashSecret(config));
  const keys = [`${PREFIX}:m:${id}`, `${PREFIX}:d:${id}`, `${PREFIX}:global`];
  const args = [limits.perMinute, limits.perDay, limits.globalPerDay, MINUTE_MS, DAY_MS, DAY_MS];

  const response = await fetch(config.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", SCRIPT, String(keys.length), ...keys, ...args.map(String)]),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Upstash responded ${response.status}`);

  const data = (await response.json()) as { result?: unknown; error?: string };
  if (data.error || !Array.isArray(data.result)) throw new Error("Unexpected Upstash response");
  const [index, ttlMs] = data.result.map(Number);
  if (!index) return { ok: true };

  const periodMs = index === 1 ? MINUTE_MS : DAY_MS;
  const remaining = ttlMs > 0 ? ttlMs : periodMs;
  return { ok: false, scope: index === 3 ? "global" : "client", retryAfterSeconds: Math.ceil(remaining / 1000) };
}

let warnedFallback = false;

/** Rate-limits one request: shared (Upstash) when configured, otherwise per instance. */
export async function limitRequest(clientKey: string, limits: Limits): Promise<RateLimitResult> {
  const config = getUpstashConfig();
  if (!config) return checkRateLimit(clientKey, limits);
  try {
    return await checkUpstash(config, clientKey, limits);
  } catch (error) {
    // Don't fail open: keep enforcing limits per instance while Redis is unavailable.
    if (!warnedFallback) {
      warnedFallback = true;
      console.error(
        "[ai] shared rate limiter unavailable; using in-memory limits:",
        error instanceof Error ? error.message : "unknown error",
      );
    }
    return checkRateLimit(clientKey, limits);
  }
}

/** Test helper. */
export function resetFallbackWarning() {
  warnedFallback = false;
}
