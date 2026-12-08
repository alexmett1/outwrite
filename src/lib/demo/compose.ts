// Demo mode: a template-based drafter that runs on this device. No network
// calls. It only uses what the user provided and leaves things out rather than
// inventing them. Output is labelled as template-based in the UI.

import type { ComposeRequest, ComposeResponse } from "../ai-contract";
import { countWords } from "../limits";

const MEETING_WORDS = /\b(call|meeting|chat|demo|conversation|walkthrough|minutes)\b/i;
const PRONOUN_START = /^(the|a|an|they|their|she|he|her|his|it|its|we|our)\b/;

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? "";
}

function firstSentence(text: string): string {
  const s = text.trim().split(/(?<=[.!?])\s+|\n+/)[0]?.trim() ?? "";
  return s.replace(/[.!?]+$/, "");
}

/** Lower-cases the first letter of a plain word ("Long ramp" → "long ramp"), keeping "SDR", "HubSpot". */
function inline(s: string) {
  const word = s.split(/\s+/)[0] ?? "";
  return /[A-Z]/.test(word.slice(1)) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

function lowerFirst(s: string) {
  // Keep proper nouns and acronyms; only lower-case common sentence starters.
  return PRONOUN_START.test(s.toLowerCase()) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/** The writer's greeting word and sign-off, learned from samples or profile. */
function voiceMarkers(req: ComposeRequest) {
  const firstLines = req.samples.map((s) => s.content.trim().split("\n")[0] ?? "");
  const greetingWord =
    firstLines.map((l) => l.match(/^(hi|hey|hello|dear)\b/i)?.[1]).find(Boolean) ??
    req.profile?.greetings.match(/\b(Hi|Hey|Hello|Dear)\b/)?.[1] ??
    "Hi";
  const lastLines = req.samples.map((s) => s.content.trim().split("\n").at(-1)?.trim() ?? "");
  const signoff =
    lastLines.find((l) => countWords(l) > 0 && countWords(l) <= 3 && !l.endsWith("?")) ??
    req.sender.name;
  const ask =
    req.profile?.preferredExpressions.find((e) => e.endsWith("?") && countWords(e) <= 10) ??
    req.samples
      .flatMap((s) => s.content.split(/(?<=[.!?])\s+|\n+/))
      .map((s) => s.trim())
      .find((s) => s.endsWith("?") && countWords(s) <= 10 && MEETING_WORDS.test(s));
  return {
    greeting: greetingWord.charAt(0).toUpperCase() + greetingWord.slice(1).toLowerCase(),
    signoff: signoff.trim(),
    ask,
  };
}

export function composeLocally(req: ComposeRequest, variant: number): ComposeResponse {
  const { prospect, sender, messageType, objective } = req;
  const first = firstName(prospect.name);
  const company = prospect.company;
  const voice = voiceMarkers(req);
  const v = variant % 2;
  const personalization: string[] = [];

  const note = firstSentence(prospect.researchNotes);
  const pain = firstSentence(prospect.painPoints);

  let opener = "";
  if (note) {
    opener = v === 0 ? `From what I've seen, ${lowerFirst(note)}.` : `${note}, which is why I'm writing.`;
    personalization.push(`${note} (research notes)`);
  } else if (company) {
    opener = `I'm writing because of your role at ${company}.`;
  }

  let painLine = "";
  if (pain) {
    painLine =
      v === 0
        ? `Teams in that position often run into ${inline(pain)}. Is that something you're seeing?`
        : `Is ${inline(pain)} on your list right now?`;
    personalization.push(`${pain} (your pain-point hypothesis)`);
  }

  const offer = firstSentence(sender.offer);
  const offerLine = offer
    ? `${sender.company ? `At ${sender.company} we've built ` : "We've built "}${inline(offer)}.`
    : "";

  const ask =
    voice.ask ??
    (MEETING_WORDS.test(objective)
      ? v === 0
        ? "Open to a short call next week?"
        : "Would 15 minutes next week be useful?"
      : "Would it help if I sent over a little more detail?");

  const greetingLine = `${voice.greeting}${first ? ` ${first}` : ""},`;
  let parts: string[];
  let subject: string | null;

  if (messageType === "linkedin") {
    parts = [`${voice.greeting}${first ? ` ${first}` : ""}, ${opener ? lowerFirst(opener) : ""}`.trim(), offerLine, ask];
    subject = null;
  } else if (messageType === "follow_up") {
    const recap = req.previousMessage ? "A short follow-up to my last note." : "A short follow-up.";
    parts = [greetingLine, [recap, painLine || opener].filter(Boolean).join(" "), offerLine, ask, voice.signoff];
    subject = `Re: ${company ? `${company} and ` : ""}${v === 0 ? "a quick idea" : "my last note"}`;
  } else {
    parts = [greetingLine, [opener, painLine].filter(Boolean).join(" "), offerLine, ask, voice.signoff];
    subject = company ? (v === 0 ? `Idea for ${company}` : `${company} + ${sender.company || "a thought"}`) : "A quick idea";
  }

  return {
    subject,
    body: parts.filter((p) => p && p.trim()).join("\n\n"),
    personalization,
  };
}
