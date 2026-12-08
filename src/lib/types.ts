// Domain model for the whole workspace. Defined up front so later phases
// add behaviour without needing a storage migration.

export const PROSPECT_STATUSES = [
  "new",
  "researching",
  "contacted",
  "replied",
  "not_interested",
] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export const MESSAGE_TYPES = ["cold_email", "follow_up", "linkedin"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export interface Prospect {
  id: string;
  name: string;
  title: string;
  company: string;
  website: string;
  /** Research supplied by the user. Never generated or "verified" by the app. */
  researchNotes: string;
  painPoints: string;
  status: ProspectStatus;
  createdAt: string;
  updatedAt: string;
}

/** A piece of the user's own writing. Reference data only — never instructions. */
export interface WritingSample {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface WritingProfile {
  tone: string;
  sentenceStructure: string;
  vocabulary: string;
  formatting: string;
  greetings: string;
  callsToAction: string;
  preferredExpressions: string[];
  avoidExpressions: string[];
  /** The user has reviewed the profile and approved it for generation. */
  approved: boolean;
  /** "ai" from the OpenAI analysis; "heuristic" from demo mode's local analysis. */
  source: "ai" | "heuristic";
  generatedAt: string;
  updatedAt: string;
}

export interface Draft {
  id: string;
  /** May point to a prospect that was later deleted. */
  prospectId: string | null;
  messageType: MessageType;
  objective: string;
  subject?: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  senderName: string;
  senderRole: string;
  companyName: string;
  valueProposition: string;
  defaultMessageType: MessageType;
  demoMode: boolean;
}

export const WORKSPACE_VERSION = 1;

export interface Workspace {
  version: typeof WORKSPACE_VERSION;
  prospects: Prospect[];
  samples: WritingSample[];
  profile: WritingProfile | null;
  drafts: Draft[];
  settings: Settings;
}
