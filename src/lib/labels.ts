import type { MessageType, ProspectStatus } from "./types";

export const PROSPECT_STATUS_LABELS: Record<ProspectStatus, string> = {
  new: "New",
  researching: "Researching",
  contacted: "Contacted",
  replied: "Replied",
  not_interested: "Not interested",
};

export const MESSAGE_TYPE_LABELS: Record<MessageType, string> = {
  cold_email: "Cold email",
  follow_up: "Follow-up email",
  linkedin: "LinkedIn message",
};
