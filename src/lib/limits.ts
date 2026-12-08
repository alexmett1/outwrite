// Field limits. Shared by the forms (maxLength + validation) and, from Phase 3,
// by the API routes, so what the UI accepts is exactly what the server accepts.

export const PROSPECT_LIMITS = {
  name: 120,
  title: 120,
  company: 120,
  website: 300,
  researchNotes: 4000,
  painPoints: 2000,
} as const;

export const SAMPLE_LIMITS = {
  title: 120,
  content: 6000,
  maxSamples: 20,
} as const;

/** Minimum material needed before a writing profile can be analysed (Phase 3). */
export const ANALYSIS_REQUIREMENTS = {
  minSamples: 2,
  minWords: 150,
} as const;

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function analysisReadiness(samples: { content: string }[]) {
  const words = samples.reduce((n, s) => n + countWords(s.content), 0);
  return {
    samples: samples.length,
    words,
    ready:
      samples.length >= ANALYSIS_REQUIREMENTS.minSamples &&
      words >= ANALYSIS_REQUIREMENTS.minWords,
  };
}

/** Caps for AI requests, enforced by the client when building requests and by the API routes. */
export const AI_LIMITS = {
  /** Total characters of writing samples sent with one request (most recent samples first). */
  sampleChars: 24000,
  objective: 600,
  previousMessage: 3000,
  senderField: 300,
  offer: 1000,
  profileField: 600,
  profileListItems: 15,
  profileListItem: 120,
  /** Hard cap on the raw request body size, in bytes. */
  requestBytes: 100_000,
} as const;
