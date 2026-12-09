"use client";

// All workspace mutations live here so pages stay presentational and every
// change goes through the same persisted update path.

import { clearComposerSession, saveComposerSession } from "./composer-session";
import { SAMPLE_LIMITS } from "./limits";
import type { ProfileFields } from "./ai-contract";
import {
  DEMO_PREFIX,
  exampleComposerSession,
  exampleProfile,
  exampleProspects,
  exampleSamples,
} from "./demo/example-data";
import type { Draft, MessageType, ProspectStatus, Settings, Workspace } from "./types";
import { createId, nowIso } from "./utils";
import type { ProspectInput, SampleInput } from "./validation";
import { createEmptyWorkspace } from "./workspace-schema";
import { replaceWorkspace, updateWorkspace } from "./workspace-store";

// --- Prospects ------------------------------------------------------------

export function createProspect(input: ProspectInput): string {
  const id = createId();
  const now = nowIso();
  updateWorkspace((ws) => ({
    ...ws,
    prospects: [...ws.prospects, { id, ...input, createdAt: now, updatedAt: now }],
  }));
  return id;
}

export function editProspect(id: string, input: ProspectInput) {
  updateWorkspace((ws) => ({
    ...ws,
    prospects: ws.prospects.map((p) =>
      p.id === id ? { ...p, ...input, updatedAt: nowIso() } : p,
    ),
  }));
}

export function setProspectStatus(id: string, status: ProspectStatus) {
  updateWorkspace((ws) => ({
    ...ws,
    prospects: ws.prospects.map((p) =>
      p.id === id && p.status !== status ? { ...p, status, updatedAt: nowIso() } : p,
    ),
  }));
}

/** Deletes the prospect. Its saved drafts are kept but unlinked. */
export function deleteProspect(id: string) {
  updateWorkspace((ws) => ({
    ...ws,
    prospects: ws.prospects.filter((p) => p.id !== id),
    drafts: ws.drafts.map((d) => (d.prospectId === id ? { ...d, prospectId: null } : d)),
  }));
}

// --- Writing samples ------------------------------------------------------

export function createSample(input: SampleInput): boolean {
  let created = false;
  updateWorkspace((ws) => {
    if (ws.samples.length >= SAMPLE_LIMITS.maxSamples) return ws;
    created = true;
    const now = nowIso();
    return {
      ...ws,
      samples: [...ws.samples, { id: createId(), ...input, createdAt: now, updatedAt: now }],
    };
  });
  return created;
}

export function editSample(id: string, input: SampleInput) {
  updateWorkspace((ws) => ({
    ...ws,
    samples: ws.samples.map((s) => (s.id === id ? { ...s, ...input, updatedAt: nowIso() } : s)),
  }));
}

export function deleteSample(id: string) {
  updateWorkspace((ws) => ({ ...ws, samples: ws.samples.filter((s) => s.id !== id) }));
}

// --- Writing profile --------------------------------------------------------

/** Stores a freshly generated profile. It needs review before it is approved. */
export function setGeneratedProfile(fields: ProfileFields, source: "ai" | "heuristic") {
  const now = nowIso();
  updateWorkspace((ws) => ({
    ...ws,
    profile: { ...fields, approved: false, source, generatedAt: now, updatedAt: now },
  }));
}

/** Saves the user's edits to the profile. Edits keep the current approval state. */
export function editProfile(fields: ProfileFields) {
  updateWorkspace((ws) =>
    ws.profile ? { ...ws, profile: { ...ws.profile, ...fields, updatedAt: nowIso() } } : ws,
  );
}

export function setProfileApproved(approved: boolean) {
  updateWorkspace((ws) =>
    ws.profile ? { ...ws, profile: { ...ws.profile, approved, updatedAt: nowIso() } } : ws,
  );
}

export function deleteProfile() {
  updateWorkspace((ws) => ({ ...ws, profile: null }));
}

// --- Drafts -----------------------------------------------------------------

export interface DraftInput {
  prospectId: string | null;
  messageType: MessageType;
  objective: string;
  subject?: string;
  body: string;
}

/** Creates a draft, or updates it when `id` is given. Returns the draft id. */
export function saveDraft(input: DraftInput, id?: string): string {
  const now = nowIso();
  const draftId = id ?? createId();
  updateWorkspace((ws) => {
    const existing = id ? ws.drafts.find((d) => d.id === id) : undefined;
    if (existing) {
      return {
        ...ws,
        drafts: ws.drafts.map((d) => (d.id === id ? { ...d, ...input, updatedAt: now } : d)),
      };
    }
    const draft: Draft = { id: draftId, ...input, createdAt: now, updatedAt: now };
    return { ...ws, drafts: [...ws.drafts, draft] };
  });
  return draftId;
}

// --- Settings ---------------------------------------------------------------

export function updateSettings(patch: Partial<Settings>) {
  updateWorkspace((ws) => {
    const changed = (Object.keys(patch) as (keyof Settings)[]).some(
      (k) => patch[k] !== ws.settings[k],
    );
    return changed ? { ...ws, settings: { ...ws.settings, ...patch } } : ws;
  });
}

export function deleteDraft(id: string) {
  updateWorkspace((ws) => ({ ...ws, drafts: ws.drafts.filter((d) => d.id !== id) }));
}

// --- Example data, import and reset ---------------------------------------------

/** Adds the fictional example prospects and samples. Existing records are untouched. */
export function loadExampleData() {
  const now = nowIso();
  updateWorkspace((ws) => {
    const prospectIds = new Set(ws.prospects.map((p) => p.id));
    const sampleIds = new Set(ws.samples.map((s) => s.id));
    const room = SAMPLE_LIMITS.maxSamples - ws.samples.length;
    return {
      ...ws,
      prospects: [...ws.prospects, ...exampleProspects(now).filter((p) => !prospectIds.has(p.id))],
      samples: [
        ...ws.samples,
        ...exampleSamples(now)
          .filter((s) => !sampleIds.has(s.id))
          .slice(0, Math.max(room, 0)),
      ],
    };
  });
}

/**
 * One-click reviewer setup: example prospects and samples, an example voice
 * profile (only if there is no profile yet), and Composer inputs prefilled for
 * the first example prospect. Existing records are untouched.
 */
export function loadSampleWorkspace() {
  loadExampleData();
  const now = nowIso();
  updateWorkspace((ws) => (ws.profile ? ws : { ...ws, profile: exampleProfile(now) }));
  saveComposerSession(exampleComposerSession());
}

/** Removes every example record. Drafts written for example prospects are kept, unlinked. */
export function removeExampleData() {
  const isExample = (id: string) => id.startsWith(DEMO_PREFIX);
  updateWorkspace((ws) => ({
    ...ws,
    prospects: ws.prospects.filter((p) => !isExample(p.id)),
    samples: ws.samples.filter((s) => !isExample(s.id)),
    drafts: ws.drafts.map((d) =>
      d.prospectId && isExample(d.prospectId) ? { ...d, prospectId: null } : d,
    ),
  }));
}

/** Replaces the whole workspace with an imported backup (already validated). */
export function importWorkspace(next: Workspace) {
  clearComposerSession();
  replaceWorkspace(next);
}

/** Clears all data. Keeps demo mode as it was, so the app stays usable. */
export function resetWorkspace() {
  clearComposerSession();
  updateWorkspace((ws) => {
    const empty = createEmptyWorkspace();
    return { ...empty, settings: { ...empty.settings, demoMode: ws.settings.demoMode } };
  });
}
