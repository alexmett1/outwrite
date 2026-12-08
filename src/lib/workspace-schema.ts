// Runtime validation for data that comes from outside the type system:
// localStorage today, imported JSON backups in Phase 4.
// Malformed records are dropped rather than failing the whole workspace.

import {
  MESSAGE_TYPES,
  PROSPECT_STATUSES,
  WORKSPACE_VERSION,
  type Draft,
  type MessageType,
  type Prospect,
  type ProspectStatus,
  type Settings,
  type Workspace,
  type WritingProfile,
  type WritingSample,
} from "./types";

type Rec = Record<string, unknown>;

const isRecord = (v: unknown): v is Rec =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;

const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const oneOf = <T extends string>(
  options: readonly T[],
  v: unknown,
  fallback: T,
): T => (options.includes(v as T) ? (v as T) : fallback);

const hasId = (r: Rec): boolean => typeof r.id === "string" && r.id.length > 0;

function timestamps(r: Rec) {
  const createdAt = str(r.createdAt) || new Date(0).toISOString();
  return { createdAt, updatedAt: str(r.updatedAt) || createdAt };
}

export const DEFAULT_SETTINGS: Settings = {
  senderName: "",
  senderRole: "",
  companyName: "",
  valueProposition: "",
  defaultMessageType: "cold_email",
  demoMode: false,
};

export function createEmptyWorkspace(): Workspace {
  return {
    version: WORKSPACE_VERSION,
    prospects: [],
    samples: [],
    profile: null,
    drafts: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

function parseProspect(v: unknown): Prospect | null {
  if (!isRecord(v) || !hasId(v) || typeof v.name !== "string") return null;
  return {
    id: v.id as string,
    name: v.name,
    title: str(v.title),
    company: str(v.company),
    website: str(v.website),
    researchNotes: str(v.researchNotes),
    painPoints: str(v.painPoints),
    status: oneOf<ProspectStatus>(PROSPECT_STATUSES, v.status, "new"),
    ...timestamps(v),
  };
}

function parseSample(v: unknown): WritingSample | null {
  if (!isRecord(v) || !hasId(v) || typeof v.content !== "string") return null;
  return {
    id: v.id as string,
    title: str(v.title),
    content: v.content,
    ...timestamps(v),
  };
}

function parseProfile(v: unknown): WritingProfile | null {
  if (!isRecord(v)) return null;
  const generatedAt = str(v.generatedAt) || new Date(0).toISOString();
  return {
    tone: str(v.tone),
    sentenceStructure: str(v.sentenceStructure),
    vocabulary: str(v.vocabulary),
    formatting: str(v.formatting),
    greetings: str(v.greetings),
    callsToAction: str(v.callsToAction),
    preferredExpressions: strList(v.preferredExpressions),
    avoidExpressions: strList(v.avoidExpressions),
    approved: v.approved === true,
    source: v.source === "heuristic" ? "heuristic" : "ai",
    generatedAt,
    updatedAt: str(v.updatedAt) || generatedAt,
  };
}

function parseDraft(v: unknown): Draft | null {
  if (!isRecord(v) || !hasId(v) || typeof v.body !== "string") return null;
  return {
    id: v.id as string,
    prospectId: typeof v.prospectId === "string" ? v.prospectId : null,
    messageType: oneOf<MessageType>(MESSAGE_TYPES, v.messageType, "cold_email"),
    objective: str(v.objective),
    ...(typeof v.subject === "string" ? { subject: v.subject } : {}),
    body: v.body,
    ...timestamps(v),
  };
}

function parseSettings(v: unknown): Settings {
  if (!isRecord(v)) return { ...DEFAULT_SETTINGS };
  return {
    senderName: str(v.senderName),
    senderRole: str(v.senderRole),
    companyName: str(v.companyName),
    valueProposition: str(v.valueProposition),
    defaultMessageType: oneOf<MessageType>(
      MESSAGE_TYPES,
      v.defaultMessageType,
      DEFAULT_SETTINGS.defaultMessageType,
    ),
    demoMode: v.demoMode === true,
  };
}

function parseList<T extends { id: string }>(v: unknown, parse: (x: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of v) {
    const parsed = parse(item);
    if (!parsed) continue;
    const id = parsed.id;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(parsed);
  }
  return out;
}

/**
 * Validate unknown data as a Workspace. Returns null when the value is not
 * recognisably an Outwrite workspace (wrong shape or unsupported version).
 */
export function parseWorkspace(value: unknown): Workspace | null {
  if (!isRecord(value)) return null;
  if (value.version !== WORKSPACE_VERSION) return null;
  return {
    version: WORKSPACE_VERSION,
    prospects: parseList(value.prospects, parseProspect),
    samples: parseList(value.samples, parseSample),
    profile: value.profile == null ? null : parseProfile(value.profile),
    drafts: parseList(value.drafts, parseDraft),
    settings: parseSettings(value.settings),
  };
}
