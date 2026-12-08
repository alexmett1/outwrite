// Server-only configuration. Never import this from a client component:
// these variables have no NEXT_PUBLIC_ prefix, so they are not bundled for the browser.

function intFromEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function getAiConfig() {
  const apiKey = process.env.OPENAI_API_KEY?.trim() || null;
  return {
    apiKey,
    model: process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini",
    baseUrl: (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, ""),
    perMinute: intFromEnv("AI_RATE_LIMIT_PER_MINUTE", 5),
    perDay: intFromEnv("AI_RATE_LIMIT_PER_DAY", 40),
    globalPerDay: intFromEnv("AI_GLOBAL_DAILY_LIMIT", 500),
  };
}
