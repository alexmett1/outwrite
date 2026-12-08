// Fixed-window, in-memory rate limiting: the fallback when the shared Upstash
// limiter (shared-rate-limit.ts) isn't configured or can't be reached.
//
// Memory is per server instance, so on serverless platforms these limits are
// best effort and reset on cold starts.

interface Window {
  count: number;
  resetAt: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const windows = new Map<string, Window>();

function hit(key: string, limit: number, periodMs: number, now: number) {
  let w = windows.get(key);
  if (!w || w.resetAt <= now) {
    w = { count: 0, resetAt: now + periodMs };
    windows.set(key, w);
  }
  if (w.count >= limit) return { ok: false as const, retryAfterMs: w.resetAt - now };
  return { ok: true as const, commit: () => void (w.count += 1) };
}

function sweep(now: number) {
  if (windows.size < 5000) return;
  for (const [key, w] of windows) if (w.resetAt <= now) windows.delete(key);
}

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number; scope: "client" | "global" };

/** Checks all windows first and only counts the request if every window has room. */
export function checkRateLimit(
  clientKey: string,
  limits: { perMinute: number; perDay: number; globalPerDay: number },
  now = Date.now(),
): RateLimitResult {
  sweep(now);
  const checks = [
    { scope: "client" as const, r: hit(`m:${clientKey}`, limits.perMinute, MINUTE, now) },
    { scope: "client" as const, r: hit(`d:${clientKey}`, limits.perDay, DAY, now) },
    { scope: "global" as const, r: hit("global", limits.globalPerDay, DAY, now) },
  ];
  for (const { scope, r } of checks) {
    if (!r.ok) return { ok: false, scope, retryAfterSeconds: Math.ceil(r.retryAfterMs / 1000) };
  }
  for (const { r } of checks) if (r.ok) r.commit();
  return { ok: true };
}

/** Test helper. */
export function resetRateLimits() {
  windows.clear();
}
