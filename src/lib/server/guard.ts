// Shared request pipeline for AI routes: configuration, origin, size, rate
// limit and JSON parsing. Returns either the parsed body or an error Response.

import type { ApiErrorBody, ApiErrorCode } from "../ai-contract";
import { AI_LIMITS } from "../limits";
import { getAiConfig } from "./config";
import { ProviderError } from "./openai";
import { limitRequest } from "./shared-rate-limit";
import { RequestError } from "./validate-request";

export function errorResponse(
  status: number,
  code: ApiErrorCode,
  message: string,
  headers?: HeadersInit,
): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function clientKey(request: Request): string {
  // On Vercel x-forwarded-for is set by the platform; elsewhere it may be absent.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

/** Blocks cross-site browser requests. Non-browser clients are covered by rate limits. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function guardAiRequest<T>(
  request: Request,
  parse: (body: unknown) => T,
): Promise<{ data: T } | { response: Response }> {
  const config = getAiConfig();
  if (!config.apiKey) {
    return {
      response: errorResponse(
        503,
        "not_configured",
        "Live generation is not configured on this server. Set OPENAI_API_KEY to enable it.",
      ),
    };
  }
  if (!isSameOrigin(request)) {
    return { response: errorResponse(403, "forbidden", "Cross-origin requests are not allowed.") };
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return { response: errorResponse(400, "bad_request", "Expected a JSON request body.") };
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > AI_LIMITS.requestBytes) {
    return { response: errorResponse(413, "payload_too_large", "The request is too large.") };
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > AI_LIMITS.requestBytes) {
    return { response: errorResponse(413, "payload_too_large", "The request is too large.") };
  }
  let data: T;
  try {
    data = parse(JSON.parse(raw));
  } catch (error) {
    if (error instanceof RequestError) {
      return { response: errorResponse(400, "bad_request", error.message) };
    }
    return { response: errorResponse(400, "bad_request", "The request body is not valid JSON.") };
  }

  // Counted last, so malformed requests don't consume the caller's quota.
  const limit = await limitRequest(clientKey(request), config);
  if (!limit.ok) {
    const message =
      limit.scope === "global"
        ? "This demo has reached its daily generation limit. Try again tomorrow."
        : "You're generating too quickly. Wait a moment and try again.";
    return {
      response: errorResponse(429, "rate_limited", message, {
        "Retry-After": String(limit.retryAfterSeconds),
      }),
    };
  }
  return { data };
}

/** Maps validation and provider failures to user-facing responses. */
export function handleAiError(error: unknown): Response {
  if (error instanceof RequestError) return errorResponse(400, "bad_request", error.message);
  if (error instanceof ProviderError) {
    switch (error.kind) {
      case "timeout":
        return errorResponse(504, "timeout", error.message);
      case "rate_limited":
        return errorResponse(429, "rate_limited", error.message);
      case "auth":
        return errorResponse(503, "not_configured", "Live generation is misconfigured on this server.");
      default:
        return errorResponse(502, "provider_error", error.message);
    }
  }
  console.error("[ai] unexpected error", error instanceof Error ? error.message : error);
  return errorResponse(500, "provider_error", "Something went wrong while generating.");
}
