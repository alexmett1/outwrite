"use client";

// A tiny external store over localStorage, read with useSyncExternalStore.
// The server (and the hydration pass) always sees the empty server snapshot,
// so server HTML and the first client render match; React then re-renders
// with the real browser data. No provider needed.

import { useSyncExternalStore } from "react";
import { loadWorkspace, saveWorkspace, STORAGE_KEY, type LoadResult } from "./storage";
import type { Workspace } from "./types";
import { createEmptyWorkspace } from "./workspace-schema";

export interface WorkspaceState {
  workspace: Workspace;
  loadStatus: LoadResult["status"];
  /** Last save failure, shown to the user; null when the last save succeeded. */
  saveError: string | null;
}

const SERVER_STATE: WorkspaceState = {
  workspace: createEmptyWorkspace(),
  loadStatus: "unavailable",
  saveError: null,
};

let state: WorkspaceState | null = null;
const listeners = new Set<() => void>();

function readFromStorage(): WorkspaceState {
  const result = loadWorkspace();
  return { workspace: result.workspace, loadStatus: result.status, saveError: null };
}

function getState(): WorkspaceState {
  if (state === null) state = readFromStorage();
  return state;
}

function emit() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  // Another tab changed the workspace (or cleared storage).
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  state = readFromStorage();
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** Apply an immutable update and persist it immediately. */
export function updateWorkspace(updater: (current: Workspace) => Workspace) {
  const current = getState();
  const next = updater(current.workspace);
  if (next === current.workspace) return;
  const result = saveWorkspace(next);
  state = { ...current, workspace: next, saveError: result.ok ? null : result.reason };
  emit();
}

/** Replace the whole workspace (used by import and reset in Phase 4). */
export function replaceWorkspace(next: Workspace) {
  updateWorkspace(() => next);
}

export function useWorkspaceState(): WorkspaceState {
  return useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
}

export function useWorkspace(): Workspace {
  return useWorkspaceState().workspace;
}

const noopSubscribe = () => () => {};

/** False during SSR and hydration, true once browser data is being rendered. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
