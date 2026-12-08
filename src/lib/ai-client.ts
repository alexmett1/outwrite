"use client";

import { useSyncExternalStore } from "react";
import type {
  AiStatus,
  AnalyzeResponse,
  ApiErrorBody,
  ComposeRequest,
  ComposeResponse,
  SamplePayload,
} from "./ai-contract";
import { analyzeLocally } from "./demo/analyze";
import { composeLocally } from "./demo/compose";
import { AI_LIMITS } from "./limits";
import type { WritingSample } from "./types";

export type AiResult<T> = { ok: true; data: T } | { ok: false; message: string };

/** POST JSON to an AI route and normalise every failure into a readable message. */
export async function postAi<T>(url: string, body: unknown, signal?: AbortSignal): Promise<AiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, message: "Cancelled." };
    }
    return { ok: false, message: "Couldn't reach the server. Check your connection and try again." };
  }
  const json = (await response.json().catch(() => null)) as T | ApiErrorBody | null;
  if (!response.ok || !json) {
    const message =
      json && typeof json === "object" && "error" in json
        ? json.error.message
        : `The server returned an unexpected response (${response.status}).`;
    return { ok: false, message };
  }
  return { ok: true, data: json as T };
}

/**
 * The samples to send with a request: most recently edited first, up to the
 * per-request character budget. Returns the count left out, so the UI can say so.
 */
export function selectSamples(samples: WritingSample[]): { payload: SamplePayload[]; omitted: number } {
  const sorted = [...samples].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const payload: SamplePayload[] = [];
  let used = 0;
  for (const s of sorted) {
    if (used + s.content.length > AI_LIMITS.sampleChars) continue;
    payload.push({ title: s.title, content: s.content });
    used += s.content.length;
  }
  return { payload, omitted: samples.length - payload.length };
}

// --- Live generation availability ---------------------------------------------

export type AiStatusState = { state: "loading" } | { state: "ready"; status: AiStatus } | { state: "error" };

let statusState: AiStatusState = { state: "loading" };
let requested = false;
const listeners = new Set<() => void>();
const LOADING: AiStatusState = { state: "loading" };

function loadStatus() {
  if (requested) return;
  requested = true;
  fetch("/api/ai/status", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<AiStatus>) : Promise.reject()))
    .then((status) => {
      statusState = { state: "ready", status };
    })
    .catch(() => {
      statusState = { state: "error" };
      requested = false; // allow a retry on the next mount
    })
    .finally(() => listeners.forEach((l) => l()));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  loadStatus();
  return () => listeners.delete(listener);
}

export function useAiStatus(): AiStatusState {
  return useSyncExternalStore(subscribe, () => statusState, () => LOADING);
}

// --- Generation entry points (live API or demo mode) --------------------------

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Demo mode runs locally and never touches the network. */
export async function runAnalyze(samples: SamplePayload[], demo: boolean): Promise<AiResult<AnalyzeResponse>> {
  if (demo) {
    await pause(400);
    return { ok: true, data: { profile: analyzeLocally(samples) } };
  }
  return postAi<AnalyzeResponse>("/api/ai/analyze", { samples });
}

let demoVariant = 0;

export async function runCompose(request: ComposeRequest, demo: boolean): Promise<AiResult<ComposeResponse>> {
  if (demo) {
    await pause(400);
    demoVariant += request.avoidDraft ? 1 : 0;
    return { ok: true, data: composeLocally(request, demoVariant) };
  }
  return postAi<ComposeResponse>("/api/ai/compose", request);
}
