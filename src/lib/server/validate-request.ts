// Strict validation of AI request bodies. Everything from the browser is
// untrusted: unknown fields are dropped, types are checked, lengths capped.

import {
  PROFILE_LIST_FIELDS,
  PROFILE_TEXT_FIELDS,
  type AnalyzeRequest,
  type ComposeRequest,
  type ProfileFields,
  type SamplePayload,
} from "../ai-contract";
import { AI_LIMITS, ANALYSIS_REQUIREMENTS, analysisReadiness, PROSPECT_LIMITS, SAMPLE_LIMITS } from "../limits";
import { MESSAGE_TYPES, type MessageType } from "../types";

export class RequestError extends Error {}

type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

function text(v: unknown, field: string, max: number, { required = false } = {}): string {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string") throw new RequestError(`${field} must be a string.`);
  const value = v.trim();
  if (required && !value) throw new RequestError(`${field} is required.`);
  if (value.length > max) throw new RequestError(`${field} exceeds ${max} characters.`);
  return value;
}

function samples(v: unknown): SamplePayload[] {
  if (!Array.isArray(v)) throw new RequestError("samples must be an array.");
  if (v.length > SAMPLE_LIMITS.maxSamples) throw new RequestError("Too many samples.");
  const out = v.map((s, i) => {
    if (!isRecord(s)) throw new RequestError(`samples[${i}] is invalid.`);
    return {
      title: text(s.title, `samples[${i}].title`, SAMPLE_LIMITS.title),
      content: text(s.content, `samples[${i}].content`, SAMPLE_LIMITS.content, { required: true }),
    };
  });
  const total = out.reduce((n, s) => n + s.content.length, 0);
  if (total > AI_LIMITS.sampleChars) {
    throw new RequestError(`Samples exceed ${AI_LIMITS.sampleChars} characters in total.`);
  }
  return out;
}

export function parseProfile(v: unknown): ProfileFields {
  if (!isRecord(v)) throw new RequestError("profile is invalid.");
  const profile = {} as ProfileFields;
  for (const key of PROFILE_TEXT_FIELDS) {
    profile[key] = text(v[key], `profile.${key}`, AI_LIMITS.profileField);
  }
  for (const key of PROFILE_LIST_FIELDS) {
    const list = v[key] ?? [];
    if (!Array.isArray(list) || list.length > AI_LIMITS.profileListItems) {
      throw new RequestError(`profile.${key} is invalid.`);
    }
    profile[key] = list
      .map((item, i) => text(item, `profile.${key}[${i}]`, AI_LIMITS.profileListItem))
      .filter(Boolean);
  }
  return profile;
}

export function parseAnalyzeRequest(body: unknown): AnalyzeRequest {
  if (!isRecord(body)) throw new RequestError("Expected a JSON object.");
  const parsed = samples(body.samples);
  const readiness = analysisReadiness(parsed);
  if (!readiness.ready) {
    throw new RequestError(
      `Analysis needs at least ${ANALYSIS_REQUIREMENTS.minSamples} samples and ${ANALYSIS_REQUIREMENTS.minWords} words.`,
    );
  }
  return { samples: parsed };
}

export function parseComposeRequest(body: unknown): ComposeRequest {
  if (!isRecord(body)) throw new RequestError("Expected a JSON object.");
  if (!MESSAGE_TYPES.includes(body.messageType as MessageType)) {
    throw new RequestError("messageType is invalid.");
  }
  const p = isRecord(body.prospect) ? body.prospect : null;
  if (!p) throw new RequestError("prospect is required.");
  const s = isRecord(body.sender) ? body.sender : {};

  const request: ComposeRequest = {
    messageType: body.messageType as MessageType,
    objective: text(body.objective, "objective", AI_LIMITS.objective, { required: true }),
    prospect: {
      name: text(p.name, "prospect.name", PROSPECT_LIMITS.name, { required: true }),
      title: text(p.title, "prospect.title", PROSPECT_LIMITS.title),
      company: text(p.company, "prospect.company", PROSPECT_LIMITS.company),
      website: text(p.website, "prospect.website", PROSPECT_LIMITS.website),
      researchNotes: text(p.researchNotes, "prospect.researchNotes", PROSPECT_LIMITS.researchNotes),
      painPoints: text(p.painPoints, "prospect.painPoints", PROSPECT_LIMITS.painPoints),
    },
    sender: {
      name: text(s.name, "sender.name", AI_LIMITS.senderField),
      role: text(s.role, "sender.role", AI_LIMITS.senderField),
      company: text(s.company, "sender.company", AI_LIMITS.senderField),
      offer: text(s.offer, "sender.offer", AI_LIMITS.offer),
    },
    profile: body.profile == null ? null : parseProfile(body.profile),
    samples: samples(body.samples ?? []),
    previousMessage: text(body.previousMessage, "previousMessage", AI_LIMITS.previousMessage),
    avoidDraft: text(body.avoidDraft, "avoidDraft", AI_LIMITS.previousMessage),
  };
  if (!request.profile && request.samples.length === 0) {
    throw new RequestError("Provide an approved writing profile or at least one writing sample.");
  }
  return request;
}
