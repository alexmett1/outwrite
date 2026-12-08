import type { ComposeResponse } from "@/lib/ai-contract";
import { guardAiRequest, handleAiError } from "@/lib/server/guard";
import { completeJson, ProviderError } from "@/lib/server/openai";
import { buildComposePrompt, COMPOSE_SCHEMA } from "@/lib/server/prompts";
import { parseComposeRequest } from "@/lib/server/validate-request";

export const maxDuration = 60;

export async function POST(request: Request) {
  const guarded = await guardAiRequest(request, parseComposeRequest);
  if ("response" in guarded) return guarded.response;
  const input = guarded.data;

  try {
    const { system, user } = buildComposePrompt(input);
    const raw = await completeJson<{ subject: unknown; body: unknown; personalization: unknown }>({
      system,
      user,
      schemaName: "outreach_message",
      schema: COMPOSE_SCHEMA,
      temperature: input.avoidDraft ? 0.9 : 0.7,
      maxTokens: 700,
    });

    const body = typeof raw.body === "string" ? raw.body.trim() : "";
    if (!body) throw new ProviderError("The AI returned an empty draft.", "failed");

    const subject =
      input.messageType === "linkedin" || typeof raw.subject !== "string" || !raw.subject.trim()
        ? null
        : raw.subject.trim().slice(0, 150);

    // Only excerpts that really appear in the draft, so the "details used"
    // panel can't list facts the message doesn't contain.
    const haystack = normalize(body);
    const personalization = Array.isArray(raw.personalization)
      ? [
          ...new Set(
            raw.personalization
              .filter((p): p is string => typeof p === "string")
              .map((p) => p.trim().replace(/^["“]|["”]$/g, ""))
              .filter((p) => p.length > 2 && p.length <= 200 && haystack.includes(normalize(p)))
              .filter((p) => !onlyIdentity(p, input.prospect)),
          ),
        ].slice(0, 8)
      : [];

    const response: ComposeResponse = { subject, body: body.slice(0, 4000), personalization };
    return Response.json(response, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiError(error);
  }
}

/** Case, whitespace and quote-style insensitive form, for matching excerpts. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** True when an excerpt only restates the prospect's name, title or company. */
function onlyIdentity(excerpt: string, prospect: { name: string; title: string; company: string }): boolean {
  const known = new Set(
    normalize(`${prospect.name} ${prospect.title} ${prospect.company} as at the of a an for`).split(/[^\p{L}\p{N}']+/u),
  );
  return normalize(excerpt)
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean)
    .every((word) => known.has(word));
}
