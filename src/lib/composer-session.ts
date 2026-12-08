// Keeps the Composer's in-progress work (inputs and unsaved draft) for the
// current browser tab, so navigating to another page and back loses nothing.
// sessionStorage is per tab and cleared when the tab closes; saved drafts live
// in the workspace (localStorage) instead.

import { MESSAGE_TYPES, type MessageType } from "./types";

const SESSION_KEY = "outwrite:composer:v1";

export interface ComposerSession {
  prospectId: string;
  messageType: MessageType;
  voice: "profile" | "samples";
  objective: string;
  previousMessage: string;
  savedId: string | null;
  draft: {
    subject: string;
    body: string;
    personalization: string[];
    generated: { subject: string; body: string };
    demo: boolean;
    context: { prospectId: string; messageType: MessageType; objective: string };
  } | null;
}

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const messageType = (v: unknown): MessageType | null =>
  MESSAGE_TYPES.includes(v as MessageType) ? (v as MessageType) : null;

function parseDraft(v: unknown): ComposerSession["draft"] {
  if (!isRecord(v) || typeof v.body !== "string") return null;
  const generated = isRecord(v.generated) ? v.generated : {};
  const context = isRecord(v.context) ? v.context : {};
  const type = messageType(context.messageType);
  if (!type || typeof context.prospectId !== "string") return null;
  return {
    subject: str(v.subject),
    body: v.body,
    personalization: Array.isArray(v.personalization)
      ? v.personalization.filter((p): p is string => typeof p === "string")
      : [],
    generated: { subject: str(generated.subject), body: str(generated.body) },
    demo: v.demo === true,
    context: { prospectId: context.prospectId, messageType: type, objective: str(context.objective) },
  };
}

export function parseComposerSession(value: unknown): ComposerSession | null {
  if (!isRecord(value)) return null;
  const type = messageType(value.messageType);
  if (!type) return null;
  return {
    prospectId: str(value.prospectId),
    messageType: type,
    voice: value.voice === "samples" ? "samples" : "profile",
    objective: str(value.objective),
    previousMessage: str(value.previousMessage),
    savedId: typeof value.savedId === "string" ? value.savedId : null,
    draft: parseDraft(value.draft),
  };
}

export function loadComposerSession(): ComposerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    return raw ? parseComposerSession(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveComposerSession(session: ComposerSession) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Best effort: losing in-progress work on navigation is the old behaviour.
  }
}

export function clearComposerSession() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
