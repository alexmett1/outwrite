// Demo mode: a local, heuristic writing-style analysis. No network calls.
// Every statement is derived from measurable features of the samples, so
// the result is honest about what it is (and labelled "heuristic" in the UI).

import type { ProfileFields, SamplePayload } from "../ai-contract";
import { countWords } from "../limits";

const GREETING = /^(hi|hey|hello|dear|good (morning|afternoon)|morning)\b[^\n]{0,40}/i;
const CONTRACTION = /\b\w+'(s|re|ve|ll|d|t|m)\b/gi;
const GENERIC_OPENERS = [
  "I hope this email finds you well",
  "I hope you're doing well",
  "I wanted to reach out",
  "Just checking in",
  "touch base",
  "circle back",
];

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => countWords(s) > 0);
}

function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let max = 0;
  for (const [v, n] of counts) {
    if (n > max) {
      best = v;
      max = n;
    }
  }
  return best;
}

const STOPWORDS = new Set(
  "a an and are as at be but by for from i if in is it it's of on or so that the this to was we what's with you your".split(" "),
);

/**
 * Phrases of 3–4 words that recur in at least two samples. Never crosses a
 * sentence boundary, never starts or ends on a filler word, and skips phrases
 * that overlap one already chosen.
 */
function recurringPhrases(samples: SamplePayload[], exclude: string[]): string[] {
  const seenIn = new Map<string, Set<number>>();
  samples.forEach((s, i) => {
    for (const sentence of sentencesOf(s.content)) {
      const words = sentence.replace(/[^\w'\s]/g, " ").split(/\s+/).filter(Boolean);
      for (const n of [4, 3]) {
        for (let j = 0; j + n <= words.length; j++) {
          const gram = words.slice(j, j + n);
          const first = gram[0].toLowerCase();
          const last = gram[n - 1].toLowerCase();
          if (STOPWORDS.has(first) || STOPWORDS.has(last)) continue;
          const key = gram.join(" ").toLowerCase();
          if (!seenIn.has(key)) seenIn.set(key, new Set());
          seenIn.get(key)!.add(i);
        }
      }
    }
  });
  const taken = exclude.map((e) => e.toLowerCase());
  const overlaps = (a: string, b: string) => {
    const aw = a.split(" ");
    const bw = new Set(b.split(" "));
    return aw.filter((w) => bw.has(w)).length >= 2;
  };
  const out: string[] = [];
  const candidates = [...seenIn.entries()]
    .filter(([, set]) => set.size >= 2)
    .map(([gram]) => gram)
    .sort((a, b) => b.length - a.length);
  for (const g of candidates) {
    if (taken.some((t) => t.includes(g) || overlaps(g, t))) continue;
    if (out.some((o) => overlaps(g, o.toLowerCase()))) continue;
    out.push(g);
    if (out.length >= 5) break;
  }
  return out;
}

function closingQuestions(samples: SamplePayload[]): string[] {
  const out: string[] = [];
  for (const s of samples) {
    const qs = sentencesOf(s.content).filter((x) => x.endsWith("?") && countWords(x) <= 12);
    const last = qs[qs.length - 1];
    if (last && !out.includes(last)) out.push(last);
  }
  return out.slice(0, 4);
}

export function analyzeLocally(samples: SamplePayload[]): ProfileFields {
  const all = samples.map((s) => s.content).join("\n\n");
  const sentences = samples.flatMap((s) => sentencesOf(s.content));
  const avgWords = Math.round(
    sentences.reduce((n, s) => n + countWords(s), 0) / Math.max(sentences.length, 1),
  );
  const questions = sentences.filter((s) => s.endsWith("?")).length;
  const exclamations = (all.match(/!/g) ?? []).length;
  const contractions = (all.match(CONTRACTION) ?? []).length;
  const totalWords = countWords(all);
  // Body paragraphs only: greeting and sign-off lines (3 words or fewer) don't count.
  const paragraphsPer = samples.map(
    (s) => s.content.split(/\n\s*\n/).filter((p) => countWords(p) > 3).length,
  );
  const avgParagraphs = Math.round(paragraphsPer.reduce((a, b) => a + b, 0) / samples.length);
  const usesBullets = /^\s*([-*•]|\d+\.)\s/m.test(all);
  const usesDashes = /\s[—–-]\s/.test(all);
  const usesEmoji = /\p{Extended_Pictographic}/u.test(all);

  const greetings = samples
    .map((s) => linesOf(s.content)[0]?.match(GREETING)?.[0])
    .filter((g): g is string => Boolean(g))
    .map((g) => g.split(/\s+/)[0].replace(/[^a-z]/gi, ""));
  const greeting = mostCommon(greetings);
  const signoffs = samples
    .map((s) => linesOf(s.content).at(-1) ?? "")
    .filter((l) => countWords(l) > 0 && countWords(l) <= 3 && !/[?]$/.test(l));
  const signoff = mostCommon(signoffs);

  const lengthWord = avgWords <= 12 ? "Short" : avgWords <= 20 ? "Medium-length" : "Long";
  const contractionRate = contractions / Math.max(totalWords, 1);
  const questionsPerSample = questions / samples.length;
  const closers = closingQuestions(samples);

  return {
    tone: [
      contractionRate > 0.02 ? "Conversational" : "Measured",
      exclamations === 0 ? "and calm; never uses exclamation marks." : `with some energy (${exclamations} exclamation marks across samples).`,
      questionsPerSample >= 1 ? "Engages the reader with questions." : "",
    ]
      .filter(Boolean)
      .join(" "),
    sentenceStructure: `${lengthWord} sentences, averaging ${avgWords} words. About ${questionsPerSample.toFixed(1)} questions per message.`,
    vocabulary:
      contractionRate > 0.02
        ? "Plain language with frequent contractions (it's, we've, I'd)."
        : "Plain language; contractions are uncommon.",
    formatting: [
      `Around ${avgParagraphs} short paragraph${avgParagraphs === 1 ? "" : "s"} per message.`,
      usesBullets ? "Uses lists." : "No bullet points.",
      usesDashes ? "Uses dashes for asides." : "",
      usesEmoji ? "Uses emoji." : "No emoji.",
    ]
      .filter(Boolean)
      .join(" "),
    greetings: [
      greeting ? `Usually opens with "${greeting} {first name},".` : "No consistent greeting.",
      signoff ? `Signs off with "${signoff}".` : "No consistent sign-off.",
    ].join(" "),
    callsToAction: closers.length
      ? `Ends with a short question, e.g. "${closers[0]}"`
      : "Ends without a direct question; the ask is stated plainly.",
    preferredExpressions: [...closers, ...recurringPhrases(samples, closers)].slice(0, 10),
    avoidExpressions: [
      ...(exclamations === 0 ? ["Exclamation marks"] : []),
      ...(usesBullets ? [] : ["Bullet points"]),
      ...GENERIC_OPENERS.filter((p) => !all.toLowerCase().includes(p.toLowerCase())).slice(0, 4),
    ],
  };
}
