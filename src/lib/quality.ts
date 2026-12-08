// Deterministic writing-quality checks for drafts. Runs locally on every edit,
// so feedback stays accurate after the user changes the AI's output.

import { countWords } from "./limits";
import type { MessageType, Prospect, WritingProfile } from "./types";

export interface QualityIssue {
  id: string;
  severity: "warning" | "suggestion";
  message: string;
}

export const LENGTH_TARGETS: Record<MessageType, { min: number; max: number }> = {
  cold_email: { min: 50, max: 125 },
  follow_up: { min: 30, max: 90 },
  linkedin: { min: 20, max: 80 },
};

export const LINKEDIN_CHAR_LIMIT = 500;

/** Phrases that make outreach read as generic or machine-written. */
const GENERIC_PHRASES = [
  "I hope this email finds you well",
  "I hope this finds you well",
  "I hope you're doing well",
  "I hope you are doing well",
  "I came across your profile",
  "I wanted to reach out",
  "I'm reaching out",
  "I am reaching out",
  "I'd love to",
  "touch base",
  "circle back",
  "just checking in",
  "just following up",
  "bumping this",
  "delve",
  "leverage",
  "unlock",
  "game-changer",
  "game changer",
  "in today's fast-paced",
  "revolutionize",
  "synergy",
  "take your business to the next level",
  "don't hesitate to",
  "at your earliest convenience",
  "I'm confident that",
  "pick your brain",
];

const HYPE_WORDS = [
  "innovative",
  "cutting-edge",
  "seamless",
  "seamlessly",
  "robust",
  "powerful",
  "best-in-class",
  "world-class",
  "amazing",
  "incredible",
  "exciting",
  "revolutionary",
  "transformative",
  "unparalleled",
  "groundbreaking",
  "state-of-the-art",
];

function includesPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, "i").test(text);
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function analyzeDraft({
  body,
  subject,
  messageType,
  prospect,
  profile,
}: {
  body: string;
  subject: string;
  messageType: MessageType;
  prospect?: Prospect;
  profile?: WritingProfile | null;
}): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const text = body.trim();
  if (!text) return issues;
  const words = countWords(text);
  const target = LENGTH_TARGETS[messageType];

  // Unfilled placeholders are the most embarrassing failure: check first.
  if (/\[[^\]]{2,40}\]|\{\{[^}]*\}\}|<(first ?name|company|name)>/i.test(text)) {
    issues.push({
      id: "placeholder",
      severity: "warning",
      message: "Contains an unfilled placeholder such as [Name]. Replace it before sending.",
    });
  }

  if (words > target.max) {
    issues.push({
      id: "too-long",
      severity: "warning",
      message: `${words} words is long for this message type. Aim for ${target.min}–${target.max}; cut background and keep the reason for reaching out.`,
    });
  } else if (words < target.min) {
    issues.push({
      id: "too-short",
      severity: "suggestion",
      message: `${words} words may be too brief to give context. ${target.min}–${target.max} usually works.`,
    });
  }

  if (messageType === "linkedin" && text.length > LINKEDIN_CHAR_LIMIT) {
    issues.push({
      id: "linkedin-chars",
      severity: "warning",
      message: `${text.length} characters. Keep LinkedIn messages under ${LINKEDIN_CHAR_LIMIT} so they read fully in the preview.`,
    });
  }

  const generic = GENERIC_PHRASES.filter((p) => includesPhrase(text, p));
  if (generic.length) {
    issues.push({
      id: "generic",
      severity: "warning",
      message: `Generic phrasing: “${generic.slice(0, 3).join("”, “")}”. Say the specific thing instead.`,
    });
  }

  const avoid = (profile?.avoidExpressions ?? []).filter(
    (p) => p.trim().length > 2 && includesPhrase(text, p.trim()),
  );
  if (avoid.length) {
    issues.push({
      id: "profile-avoid",
      severity: "warning",
      message: `Uses expressions your profile says to avoid: “${avoid.slice(0, 3).join("”, “")}”.`,
    });
  }

  const hype = HYPE_WORDS.filter((w) => includesPhrase(text, w));
  if (hype.length >= 1) {
    issues.push({
      id: "hype",
      severity: hype.length > 1 ? "warning" : "suggestion",
      message: `Hype adjectives (${hype.slice(0, 4).join(", ")}) weaken credibility. Replace with a concrete detail or remove.`,
    });
  }

  const firstSentence = sentences(text).find((s) => !/^(hi|hey|hello|dear)\b[^.!?]*[,!]?$/i.test(s)) ?? "";
  if (/^(my name is|i am|i'm|i work|i run|we are|we're|our company)\b/i.test(firstSentence)) {
    issues.push({
      id: "self-intro",
      severity: "suggestion",
      message: "Opens by talking about you. Lead with something relevant to them instead.",
    });
  }

  const questions = (text.match(/\?/g) ?? []).length;
  if (questions > 2) {
    issues.push({
      id: "many-questions",
      severity: "suggestion",
      message: `${questions} questions. One clear ask is easier to answer.`,
    });
  } else if (questions === 0 && !/\b(let me know|reply|worth a|open to|would you|could we|happy to)\b/i.test(text)) {
    issues.push({
      id: "no-cta",
      severity: "suggestion",
      message: "No clear call to action. End with one easy-to-answer ask.",
    });
  }

  const exclamations = (text.match(/!/g) ?? []).length;
  if (exclamations > 1) {
    issues.push({
      id: "exclamations",
      severity: "suggestion",
      message: `${exclamations} exclamation marks. Fewer reads as more confident.`,
    });
  }

  const longest = sentences(text).reduce((max, s) => Math.max(max, countWords(s)), 0);
  if (longest > 32) {
    issues.push({
      id: "long-sentence",
      severity: "suggestion",
      message: `A ${longest}-word sentence. Split it so it can be skimmed.`,
    });
  }

  if (prospect) {
    const anchors = [prospect.company, prospect.name.split(/\s+/)[0]].filter(
      (a) => a && a.length > 1,
    );
    const mentions = anchors.some((a) => includesPhrase(text, a));
    if (!mentions) {
      issues.push({
        id: "no-personalization",
        severity: "suggestion",
        message: `Doesn't mention ${prospect.name.split(/\s+/)[0]} or ${prospect.company || "their company"}. It could be sent to anyone.`,
      });
    }
  }

  if (messageType !== "linkedin") {
    const s = subject.trim();
    if (!s) {
      issues.push({ id: "no-subject", severity: "warning", message: "Add a subject line." });
    } else if (countWords(s) > 8 || s.length > 60) {
      issues.push({
        id: "long-subject",
        severity: "suggestion",
        message: "Long subject line. 2–6 words is easier to scan in an inbox.",
      });
    }
  }

  return issues;
}
