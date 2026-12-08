import type { ProfileFields } from "@/lib/ai-contract";

export const PROFILE_FIELD_LABELS: Record<keyof ProfileFields, string> = {
  tone: "Tone",
  sentenceStructure: "Sentence structure",
  vocabulary: "Vocabulary",
  formatting: "Formatting",
  greetings: "Greetings and sign-offs",
  callsToAction: "Calls to action",
  preferredExpressions: "Preferred expressions",
  avoidExpressions: "Expressions to avoid",
};
