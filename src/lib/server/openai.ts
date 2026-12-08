// Minimal OpenAI Chat Completions client using fetch (no SDK dependency).
// Uses Structured Outputs (json_schema, strict) so responses always parse.

import { getAiConfig } from "./config";

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly kind: "timeout" | "rate_limited" | "auth" | "refused" | "failed",
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 45_000;

export async function completeJson<T>({
  system,
  user,
  schemaName,
  schema,
  temperature,
  maxTokens,
}: {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  temperature: number;
  maxTokens: number;
}): Promise<T> {
  const config = getAiConfig();
  if (!config.apiKey) throw new ProviderError("OpenAI API key is not configured.", "auth");

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: schemaName, strict: true, schema },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new ProviderError("The AI provider took too long to respond.", "timeout");
    }
    throw new ProviderError("Could not reach the AI provider. Try again in a moment.", "failed");
  }

  if (!response.ok) {
    // Log status only. Never log request bodies: they contain user data.
    console.error(`[ai] provider responded ${response.status}`);
    if (response.status === 401 || response.status === 403) {
      throw new ProviderError("The AI provider rejected the server's credentials.", "auth");
    }
    if (response.status === 429) {
      throw new ProviderError("The AI provider is rate limiting requests. Try again shortly.", "rate_limited");
    }
    throw new ProviderError("The AI provider returned an error. Try again in a moment.", "failed");
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  } | null;
  const choice = data?.choices?.[0];
  if (choice?.message?.refusal) throw new ProviderError("The AI declined this request.", "refused");
  if (choice?.finish_reason === "length") {
    throw new ProviderError("The AI response was cut off. Try a shorter input.", "failed");
  }
  const content = choice?.message?.content;
  if (!content) throw new ProviderError("The AI returned an empty response.", "failed");

  try {
    return JSON.parse(content) as T;
  } catch {
    throw new ProviderError("The AI returned an unreadable response.", "failed");
  }
}
