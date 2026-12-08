"use client";

import Link from "next/link";
import type { AiStatusState } from "@/lib/ai-client";
import { updateSettings } from "@/lib/workspace-actions";

export function isLive(status: AiStatusState): boolean {
  return status.state === "ready" && status.status.live;
}

/** Demo mode always works; live mode needs the server to have a key. */
export function canGenerate(status: AiStatusState, demo: boolean): boolean {
  return demo || isLive(status);
}

/**
 * Explains how generation will run: demo mode (local templates), or why live
 * generation is unavailable (with a one-click switch to demo mode).
 * Renders nothing when live generation is available and demo mode is off.
 */
export function GenerationModeNote({ status, demo }: { status: AiStatusState; demo: boolean }) {
  if (demo) {
    return (
      <p className="text-[12px] leading-relaxed text-fg-subtle">
        <span className="font-medium text-fg-muted">Demo mode:</span> output is produced on this
        device from templates and simple analysis, not AI. Nothing is sent anywhere.{" "}
        <Link href="/settings#demo" className="text-accent hover:underline">
          Change
        </Link>
      </p>
    );
  }
  if (status.state === "loading" || isLive(status)) return null;
  return (
    <p className="text-[12px] leading-relaxed text-fg-subtle">
      {status.state === "error"
        ? "Couldn't check whether live generation is available. Reload to try again, or "
        : "Live generation isn't configured on this server (no OpenAI API key). "}
      <button
        type="button"
        onClick={() => updateSettings({ demoMode: true })}
        className="font-medium text-accent hover:underline"
      >
        {status.state === "error" ? "use demo mode" : "Use demo mode"}
      </button>{" "}
      to try the workflow without one.
    </p>
  );
}
