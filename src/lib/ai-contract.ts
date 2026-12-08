// Request/response shapes shared by the browser and the API routes.

import type { MessageType, WritingProfile } from "./types";

export type ProfileFields = Omit<WritingProfile, "approved" | "source" | "generatedAt" | "updatedAt">;

export const PROFILE_TEXT_FIELDS = [
  "tone",
  "sentenceStructure",
  "vocabulary",
  "formatting",
  "greetings",
  "callsToAction",
] as const satisfies readonly (keyof ProfileFields)[];

export const PROFILE_LIST_FIELDS = [
  "preferredExpressions",
  "avoidExpressions",
] as const satisfies readonly (keyof ProfileFields)[];

export interface SamplePayload {
  title: string;
  content: string;
}

export interface AnalyzeRequest {
  samples: SamplePayload[];
}

export interface AnalyzeResponse {
  profile: ProfileFields;
}

export interface ComposeRequest {
  messageType: MessageType;
  objective: string;
  prospect: {
    name: string;
    title: string;
    company: string;
    website: string;
    researchNotes: string;
    painPoints: string;
  };
  sender: {
    name: string;
    role: string;
    company: string;
    offer: string;
  };
  /** null when the user chose "samples only". */
  profile: ProfileFields | null;
  samples: SamplePayload[];
  /** For follow-ups: the message being followed up on. */
  previousMessage: string;
  /** On regenerate: the draft to move away from. */
  avoidDraft: string;
}

export interface ComposeResponse {
  subject: string | null;
  body: string;
  /** Facts from the prospect record that the draft relies on, so the user can verify them. */
  personalization: string[];
}

export type ApiErrorCode =
  | "not_configured"
  | "forbidden"
  | "bad_request"
  | "payload_too_large"
  | "rate_limited"
  | "provider_error"
  | "timeout";

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}

export interface AiStatus {
  live: boolean;
  model: string | null;
}
