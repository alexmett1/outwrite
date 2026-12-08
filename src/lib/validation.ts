import { PROSPECT_LIMITS, SAMPLE_LIMITS } from "./limits";
import type { ProspectStatus } from "./types";

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export interface ProspectInput {
  name: string;
  title: string;
  company: string;
  website: string;
  researchNotes: string;
  painPoints: string;
  status: ProspectStatus;
}

export interface SampleInput {
  title: string;
  content: string;
}

function tooLong(value: string, max: number): string | undefined {
  return value.length > max ? `Keep this under ${max.toLocaleString()} characters.` : undefined;
}

/**
 * Accepts "acme.com", "www.acme.com/about" or a full URL. Returns the
 * normalised https URL, or null when it is not a plausible web address.
 */
export function normalizeWebsite(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withProtocol);
    if (!url.hostname.includes(".") || /\s/.test(value)) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** Only http(s) URLs are ever rendered as links (guards against javascript: URLs in imported data). */
export function safeExternalUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function validateProspect(
  input: ProspectInput,
): { ok: true; value: ProspectInput } | { ok: false; errors: FieldErrors<keyof ProspectInput> } {
  const value: ProspectInput = {
    ...input,
    name: input.name.trim(),
    title: input.title.trim(),
    company: input.company.trim(),
    researchNotes: input.researchNotes.trim(),
    painPoints: input.painPoints.trim(),
  };
  const errors: FieldErrors<keyof ProspectInput> = {};

  if (!value.name) errors.name = "Name is required.";
  for (const key of ["name", "title", "company", "researchNotes", "painPoints"] as const) {
    errors[key] ??= tooLong(value[key], PROSPECT_LIMITS[key]);
  }

  const website = normalizeWebsite(input.website);
  if (website === null) errors.website = "Enter a valid web address, e.g. acme.com.";
  else value.website = website;
  errors.website ??= tooLong(value.website, PROSPECT_LIMITS.website);

  const hasErrors = Object.values(errors).some(Boolean);
  return hasErrors ? { ok: false, errors } : { ok: true, value };
}

export function validateSample(
  input: SampleInput,
): { ok: true; value: SampleInput } | { ok: false; errors: FieldErrors<keyof SampleInput> } {
  const value = { title: input.title.trim(), content: input.content.trim() };
  const errors: FieldErrors<keyof SampleInput> = {};
  if (!value.content) errors.content = "Paste some writing to use as a sample.";
  errors.content ??= tooLong(value.content, SAMPLE_LIMITS.content);
  errors.title = tooLong(value.title, SAMPLE_LIMITS.title);
  const hasErrors = Object.values(errors).some(Boolean);
  return hasErrors ? { ok: false, errors } : { ok: true, value };
}
