"use client";

import { Check, Circle, LoaderCircle, Pencil, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { canGenerate, GenerationModeNote } from "@/components/ui/live-status";
import { runAnalyze, selectSamples, useAiStatus } from "@/lib/ai-client";
import { PROFILE_LIST_FIELDS, PROFILE_TEXT_FIELDS } from "@/lib/ai-contract";
import { ANALYSIS_REQUIREMENTS, analysisReadiness } from "@/lib/limits";
import type { WritingProfile, WritingSample } from "@/lib/types";
import { cn, formatRelative } from "@/lib/utils";
import { editProfile, setGeneratedProfile, setProfileApproved } from "@/lib/workspace-actions";
import { ProfileFormDialog } from "./profile-form-dialog";
import { PROFILE_FIELD_LABELS } from "./profile-labels";

export function ProfilePanel({
  profile,
  samples,
  demo,
}: {
  profile: WritingProfile | null;
  samples: WritingSample[];
  demo: boolean;
}) {
  const aiStatus = useAiStatus();
  const [analyzing, setAnalyzing] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"none" | "edit" | "reanalyze">("none");

  const readiness = analysisReadiness(samples);
  const { payload, omitted } = selectSamples(samples);
  const canAnalyze = readiness.ready && canGenerate(aiStatus, demo);

  const analyze = async () => {
    if (analyzing) return;
    setDialog("none");
    setAnalyzing(true);
    setError(null);
    setAnnouncement("Analyzing your writing samples…");
    const result = await runAnalyze(payload, demo);
    setAnalyzing(false);
    if (result.ok) {
      setGeneratedProfile(result.data.profile, demo ? "heuristic" : "ai");
      // The first analysis swaps the Analyze button for the profile view; move
      // focus to its heading so keyboard users don't land back at the page top.
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (!active || active === document.body) headingRef.current?.focus();
      });
      setAnnouncement("Writing profile ready. Review it, then approve it to use it in the Composer.");
    } else {
      setAnnouncement("");
      setError(result.message);
    }
  };

  const samplesChanged =
    profile !== null && samples.some((s) => s.updatedAt > profile.generatedAt);

  const analyzeButton = (label: string) => (
    <Button
      variant={profile ? "secondary" : "primary"}
      onClick={profile ? () => setDialog("reanalyze") : analyze}
      disabled={!canAnalyze}
      busy={analyzing}
    >
      {analyzing ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : profile ? (
        <RefreshCw aria-hidden />
      ) : (
        <Sparkles aria-hidden />
      )}
      {analyzing ? "Analyzing…" : label}
    </Button>
  );

  return (
    <Card>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 ref={headingRef} tabIndex={-1} className="text-[13px] font-medium text-fg outline-none">
              Writing profile
            </h2>
            {profile && <ProfileBadge approved={profile.approved} />}
          </div>
          <p className="mt-0.5 text-[12px] text-fg-subtle">
            {profile
              ? `${profile.source === "heuristic" ? "Heuristic analysis (demo mode)" : "AI analysis"} · generated ${formatRelative(profile.generatedAt)} · edited ${formatRelative(profile.updatedAt)}`
              : "A description of how you write, generated from your samples and edited by you."}
          </p>
        </div>
        {profile && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setDialog("edit")} disabled={analyzing}>
              <Pencil aria-hidden /> Edit
            </Button>
            {analyzeButton("Re-analyze")}
            {profile.approved ? (
              <Button onClick={() => setProfileApproved(false)} disabled={analyzing}>
                Revoke approval
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setProfileApproved(true)} disabled={analyzing}>
                <Check aria-hidden /> Approve profile
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4 p-4" aria-busy={analyzing}>
        {error && (
          <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}

        {!profile ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <Requirements samples={readiness.samples} words={readiness.words} />
            <div className="flex flex-col gap-2 sm:items-end">
              {analyzeButton("Analyze my writing")}
              <GenerationModeNote status={aiStatus} demo={demo} />
            </div>
          </div>
        ) : (
          <>
            {!profile.approved && (
              <p className="rounded-md bg-accent-subtle px-3 py-2 text-[13px] text-fg">
                Review the profile below and edit anything that doesn&rsquo;t sound like you. Approve it
                to use it in the Composer.
              </p>
            )}
            {samplesChanged && (
              <p className="text-[12px] text-fg-subtle">
                Your samples have changed since this profile was generated. Re-analyze to include them.
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {PROFILE_TEXT_FIELDS.map((k) => (
                <div key={k}>
                  <dt className="text-[12px] font-medium text-fg-muted">{PROFILE_FIELD_LABELS[k]}</dt>
                  <dd className="mt-0.5 text-[13px] leading-relaxed text-fg">
                    {profile[k] || <span className="text-fg-subtle">Not specified</span>}
                  </dd>
                </div>
              ))}
              {PROFILE_LIST_FIELDS.map((k) => (
                <div key={k}>
                  <dt className="text-[12px] font-medium text-fg-muted">{PROFILE_FIELD_LABELS[k]}</dt>
                  <dd className="mt-1">
                    {profile[k].length ? (
                      <ul className="flex flex-wrap gap-1.5">
                        {profile[k].map((item) => (
                          <li
                            key={item}
                            className={cn(
                              "rounded border px-1.5 py-0.5 text-[12px]",
                              k === "avoidExpressions"
                                ? "border-border text-fg-muted line-through decoration-fg-subtle/60"
                                : "border-accent/25 bg-accent-subtle text-fg",
                            )}
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[13px] text-fg-subtle">None listed</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <GenerationModeNote status={aiStatus} demo={demo} />
          </>
        )}
        {omitted > 0 && (
          <p className="text-[12px] text-fg-subtle">
            {omitted} older {omitted === 1 ? "sample is" : "samples are"} left out to stay within the
            per-request size limit.
          </p>
        )}
      </div>

      {dialog === "edit" && profile && (
        <ProfileFormDialog
          profile={profile}
          onClose={() => setDialog("none")}
          onSave={(fields) => {
            editProfile(fields);
            setDialog("none");
          }}
        />
      )}
      {dialog === "reanalyze" && (
        <ConfirmDialog
          title="Replace your writing profile?"
          confirmLabel="Re-analyze"
          onCancel={() => setDialog("none")}
          onConfirm={analyze}
        >
          A new profile will be generated from your current samples. Your edits to the existing
          profile will be lost, and the new profile will need approval.
        </ConfirmDialog>
      )}
    </Card>
  );
}

function ProfileBadge({ approved }: { approved: boolean }) {
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-[11px] font-medium",
        approved ? "bg-accent-subtle text-accent" : "bg-surface-muted text-fg-muted",
      )}
    >
      {approved ? "Approved" : "Needs review"}
    </span>
  );
}

function Requirements({ samples, words }: { samples: number; words: number }) {
  const items = [
    {
      done: samples >= ANALYSIS_REQUIREMENTS.minSamples,
      label: `At least ${ANALYSIS_REQUIREMENTS.minSamples} samples`,
      detail: `${samples} added`,
    },
    {
      done: words >= ANALYSIS_REQUIREMENTS.minWords,
      label: `At least ${ANALYSIS_REQUIREMENTS.minWords} words in total`,
      detail: `${words.toLocaleString()} so far`,
    },
  ];
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-start gap-2 text-[13px]">
          {item.done ? (
            <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          ) : (
            <Circle className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
          )}
          <span className={item.done ? "text-fg" : "text-fg-muted"}>
            {item.label}
            <span className="block text-[12px] text-fg-subtle">
              {item.detail}
              <span className="sr-only">{item.done ? ", done" : ", not yet met"}</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
