import type { AnalyzeResponse } from "@/lib/ai-contract";
import { guardAiRequest, handleAiError } from "@/lib/server/guard";
import { completeJson } from "@/lib/server/openai";
import { buildAnalyzePrompt, PROFILE_SCHEMA } from "@/lib/server/prompts";
import { parseAnalyzeRequest, parseProfile } from "@/lib/server/validate-request";

export const maxDuration = 60;

export async function POST(request: Request) {
  const guarded = await guardAiRequest(request, parseAnalyzeRequest);
  if ("response" in guarded) return guarded.response;

  try {
    const { system, user } = buildAnalyzePrompt(guarded.data);
    const raw = await completeJson<unknown>({
      system,
      user,
      schemaName: "writing_profile",
      schema: PROFILE_SCHEMA,
      temperature: 0.3,
      maxTokens: 1200,
    });
    // Re-validate model output with the same rules as user input.
    const body: AnalyzeResponse = { profile: parseProfile(clampProfile(raw)) };
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiError(error);
  }
}

/** Trims over-long model output instead of rejecting an otherwise good result. */
function clampProfile(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") out[key] = value.trim().slice(0, 600);
    else if (Array.isArray(value)) {
      out[key] = value
        .filter((v): v is string => typeof v === "string")
        // Placeholders like "Hi [Name]," would be copied into drafts unfilled.
        .filter((v) => !/\[[^\]]*\]|\{\{|<[a-z ]+>/i.test(v))
        .slice(0, 15)
        .map((v) => v.trim().slice(0, 120));
    } else out[key] = value;
  }
  return out;
}
