// Thin, failure-tolerant wrapper around localStorage.
// Every function is a no-op on the server.

import type { Workspace } from "./types";
import { createEmptyWorkspace, parseWorkspace } from "./workspace-schema";

export const STORAGE_KEY = "outwrite:workspace:v1";
const CORRUPT_BACKUP_KEY = "outwrite:workspace:corrupt";

export type LoadResult =
  | { status: "empty"; workspace: Workspace }
  | { status: "loaded"; workspace: Workspace }
  /** Stored data was unreadable; a raw copy was preserved under CORRUPT_BACKUP_KEY. */
  | { status: "recovered"; workspace: Workspace }
  | { status: "unavailable"; workspace: Workspace };

export type SaveResult = { ok: true } | { ok: false; reason: string };

const isBrowser = () => typeof window !== "undefined";

export function loadWorkspace(): LoadResult {
  if (!isBrowser()) return { status: "unavailable", workspace: createEmptyWorkspace() };

  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage disabled (e.g. some privacy modes).
    return { status: "unavailable", workspace: createEmptyWorkspace() };
  }
  if (raw === null) return { status: "empty", workspace: createEmptyWorkspace() };

  let parsed: Workspace | null = null;
  try {
    parsed = parseWorkspace(JSON.parse(raw));
  } catch {
    parsed = null;
  }
  if (parsed) return { status: "loaded", workspace: parsed };

  // Keep the unreadable data instead of silently discarding it.
  try {
    window.localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
  } catch {
    /* best effort */
  }
  return { status: "recovered", workspace: createEmptyWorkspace() };
}

export function saveWorkspace(workspace: Workspace): SaveResult {
  if (!isBrowser()) return { ok: false, reason: "Storage is not available on the server." };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    return { ok: true };
  } catch (error) {
    const quota =
      error instanceof DOMException &&
      (error.name === "QuotaExceededError" || error.code === 22);
    return {
      ok: false,
      reason: quota
        ? "Browser storage is full. Export a backup and remove unused data."
        : "Browser storage is unavailable. Changes will be lost when you close this tab.",
    };
  }
}
