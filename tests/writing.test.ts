import { describe, expect, it } from "vitest";
import type { ComposeRequest } from "@/lib/ai-contract";
import { analyzeLocally } from "@/lib/demo/analyze";
import { composeLocally } from "@/lib/demo/compose";
import { exampleSamples } from "@/lib/demo/example-data";
import { analyzeDraft } from "@/lib/quality";
import type { Prospect } from "@/lib/types";

const prospect: Prospect = {
  id: "p",
  name: "Dana Lee",
  title: "Head of Sales",
  company: "Brightline",
  website: "",
  researchNotes: "",
  painPoints: "",
  status: "new",
  createdAt: "",
  updatedAt: "",
};

const ids = (body: string, extra: Partial<Parameters<typeof analyzeDraft>[0]> = {}) =>
  analyzeDraft({ body, subject: "Ramp time at Brightline", messageType: "cold_email", prospect, ...extra }).map(
    (i) => i.id,
  );

const goodEmail = `Hi Dana,

Brightline doubled its SDR team this year, and new reps usually take a quarter or more to hit quota. We help sales leaders cut that ramp by pairing each rep with call reviews from their first week, so managers spend less time on one-off coaching.

Would a 15-minute call next Tuesday be useful to compare notes on how you onboard?

Sam`;

describe("analyzeDraft", () => {
  it("returns nothing for an empty body", () => {
    expect(analyzeDraft({ body: "  ", subject: "", messageType: "cold_email" })).toEqual([]);
  });

  it("accepts a specific, well-sized email", () => {
    expect(ids(goodEmail)).toEqual([]);
  });

  it("flags placeholders, generic phrases and hype", () => {
    const found = ids(`Hi [First Name],\n\nI hope this email finds you well. Our innovative, seamless platform helps Brightline. Let me know.`);
    expect(found).toEqual(expect.arrayContaining(["placeholder", "generic", "hype"]));
  });

  it("matches phrases case-insensitively and on word boundaries", () => {
    expect(ids("we LEVERAGE data at Brightline. Let me know?")).toContain("generic");
    expect(ids("Leveraged buyouts at Brightline. Let me know?")).not.toContain("generic");
  });

  it("flags expressions the profile says to avoid", () => {
    const profile = {
      tone: "",
      sentenceStructure: "",
      vocabulary: "",
      formatting: "",
      greetings: "",
      callsToAction: "",
      preferredExpressions: [],
      avoidExpressions: ["quick question"],
      approved: true,
      source: "ai" as const,
      generatedAt: "",
      updatedAt: "",
    };
    expect(ids(`Quick question for Brightline: open to a chat?`, { profile })).toContain("profile-avoid");
  });

  it("checks message-type rules", () => {
    const long = "word ".repeat(130) + "Brightline?";
    expect(ids(long)).toContain("too-long");
    expect(ids("Brightline?", { subject: "" })).toContain("no-subject");
    const linkedin = analyzeDraft({ body: "x".repeat(600), subject: "", messageType: "linkedin" }).map((i) => i.id);
    expect(linkedin).toContain("linkedin-chars");
    expect(linkedin).not.toContain("no-subject");
  });

  it("notices missing personalisation and a missing ask", () => {
    const found = ids("We help companies ramp reps faster with structured call reviews every week.");
    expect(found).toEqual(expect.arrayContaining(["no-personalization", "no-cta"]));
  });

  it("flags a self-introduction opener after the greeting", () => {
    expect(ids("Hi Dana,\n\nMy name is Sam and I work at Acme. Open to a chat about Brightline?")).toContain(
      "self-intro",
    );
  });
});

const baseRequest: ComposeRequest = {
  messageType: "cold_email",
  objective: "Book a short call",
  prospect: {
    name: "Dana Lee",
    title: "Head of Sales",
    company: "Brightline",
    website: "",
    researchNotes: "",
    painPoints: "",
  },
  sender: { name: "Sam", role: "", company: "", offer: "" },
  profile: null,
  samples: [{ title: "", content: "Hey Priya,\n\nSaw the launch. Worth a chat?\n\nSam" }],
  previousMessage: "",
  avoidDraft: "",
};

describe("demo composer", () => {
  it("invents nothing when research notes and pain points are empty", () => {
    const out = composeLocally(baseRequest, 0);
    expect(out.personalization).toEqual([]);
    expect(out.body).not.toMatch(/\[|\{\{|undefined|null/);
    expect(out.body).toContain("Brightline");
    // Greeting learned from the sample.
    expect(out.body.startsWith("Hey Dana,")).toBe(true);
  });

  it("only personalises with supplied facts and labels their source", () => {
    const out = composeLocally(
      {
        ...baseRequest,
        prospect: { ...baseRequest.prospect, researchNotes: "Opened a Denver office in March.", painPoints: "Long ramp for new reps" },
      },
      0,
    );
    expect(out.body).toContain("Denver office");
    expect(out.personalization).toEqual([
      "Opened a Denver office in March (research notes)",
      "Long ramp for new reps (your pain-point hypothesis)",
    ]);
  });

  it("returns no subject for LinkedIn and varies on regenerate", () => {
    expect(composeLocally({ ...baseRequest, messageType: "linkedin" }, 0).subject).toBeNull();
    const a = composeLocally({ ...baseRequest, prospect: { ...baseRequest.prospect, painPoints: "Churn" } }, 0);
    const b = composeLocally({ ...baseRequest, prospect: { ...baseRequest.prospect, painPoints: "Churn" } }, 1);
    expect(a.body).not.toBe(b.body);
  });
});

describe("demo analysis", () => {
  it("produces a complete profile from the example samples", () => {
    const profile = analyzeLocally(exampleSamples("2026-01-01T00:00:00.000Z"));
    for (const key of ["tone", "sentenceStructure", "vocabulary", "formatting", "greetings", "callsToAction"] as const) {
      expect(profile[key].length).toBeGreaterThan(0);
    }
    expect(Array.isArray(profile.preferredExpressions)).toBe(true);
    expect(profile.preferredExpressions.length).toBeLessThanOrEqual(10);
  });
});
