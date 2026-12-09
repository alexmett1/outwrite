// Example records for exploring Outwrite without entering data.
// All ids start with DEMO_PREFIX so they can be removed cleanly later.
// The people and companies are fictional.

import type { ComposerSession } from "../composer-session";
import type { Prospect, WritingProfile, WritingSample } from "../types";
import { analyzeLocally } from "./analyze";

export const DEMO_PREFIX = "demo-";

/** The prospect and objective the "Try with sample data" flow opens the Composer with. */
export const EXAMPLE_PROSPECT_ID = `${DEMO_PREFIX}prospect-1`;
export const EXAMPLE_OBJECTIVE =
  "Book a 15-minute call about helping new SDRs ramp faster with coaching from their own calls.";

export function exampleProspects(now: string): Prospect[] {
  const base = { createdAt: now, updatedAt: now, website: "" };
  return [
    {
      ...base,
      id: `${DEMO_PREFIX}prospect-1`,
      name: "Maya Lindqvist",
      title: "VP of Sales",
      company: "Northwind Freight",
      website: "https://example.com",
      researchNotes:
        "Northwind Freight is hiring six SDRs in Denver this quarter. Maya posted that new reps take about four months to hit quota.",
      painPoints: "Long ramp time for new SDRs\nManagers have little time for call coaching",
      status: "researching",
    },
    {
      ...base,
      id: `${DEMO_PREFIX}prospect-2`,
      name: "Tomás Reyes",
      title: "Head of Revenue Operations",
      company: "Brightline Health",
      researchNotes: "Brightline Health moved from Salesforce to HubSpot last spring.",
      painPoints: "Inconsistent call notes after the CRM migration",
      status: "new",
    },
    {
      ...base,
      id: `${DEMO_PREFIX}prospect-3`,
      name: "Priya Nair",
      title: "Sales Enablement Lead",
      company: "Kestrel Analytics",
      researchNotes: "",
      painPoints: "",
      status: "contacted",
    },
  ];
}

export function exampleSamples(now: string): WritingSample[] {
  const base = { createdAt: now, updatedAt: now };
  return [
    {
      ...base,
      id: `${DEMO_PREFIX}sample-1`,
      title: "Cold email (example)",
      content:
        "Hi Jordan,\n\nSaw you're hiring three SDRs in Austin. How are you planning to ramp them? Most teams I talk to lose a month before new reps book their first meeting.\n\nWe help managers coach from reps' own calls, so nobody waits for a ride-along. Happy to share what's worked for teams your size.\n\nWorth 15 minutes next week?\n\nAlex",
    },
    {
      ...base,
      id: `${DEMO_PREFIX}sample-2`,
      title: "Follow-up after a demo (example)",
      content:
        "Hi Sam,\n\nThanks for the time today. Two things you asked about: call scoring works on your existing recordings, and setup takes about a day.\n\nIf it helps, I can walk your team leads through it on Thursday. Does 2pm work? If not, send me a time that suits you.\n\nAlex",
    },
    {
      ...base,
      id: `${DEMO_PREFIX}sample-3`,
      title: "LinkedIn note (example)",
      content:
        "Hi Morgan, congrats on the new role. Onboarding a sales team in your first quarter is a lot. I work with enablement leads on exactly that and I'm happy to share what's worked for others.\n\nWorth 15 minutes next week?\n\nAlex",
    },
  ];
}

/**
 * A voice profile built from the example samples with the local heuristic
 * analyser. It is pre-approved because it describes fictional example writing;
 * profiles built from a user's own samples still start as "Needs review".
 */
export function exampleProfile(now: string): WritingProfile {
  const fields = analyzeLocally(exampleSamples(now).map(({ title, content }) => ({ title, content })));
  return { ...fields, approved: true, source: "heuristic", generatedAt: now, updatedAt: now };
}

/** Composer inputs for the "Try with sample data" flow: prospect and objective prefilled, no draft yet. */
export function exampleComposerSession(): ComposerSession {
  return {
    prospectId: EXAMPLE_PROSPECT_ID,
    messageType: "cold_email",
    voice: "profile",
    objective: EXAMPLE_OBJECTIVE,
    previousMessage: "",
    savedId: null,
    draft: null,
  };
}
