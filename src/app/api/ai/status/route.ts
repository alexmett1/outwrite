import { connection } from "next/server";
import type { AiStatus } from "@/lib/ai-contract";
import { getAiConfig } from "@/lib/server/config";

/** Tells the UI whether live generation is available. Never reveals the key. */
export async function GET() {
  await connection(); // evaluate per request, not at build time
  const config = getAiConfig();
  const body: AiStatus = { live: Boolean(config.apiKey), model: config.apiKey ? config.model : null };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
