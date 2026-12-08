"use client";

import { LoaderCircle, PenLine, Sparkles, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { canGenerate, GenerationModeNote } from "@/components/ui/live-status";
import { Skeleton } from "@/components/ui/skeleton";
import { runCompose, selectSamples, useAiStatus } from "@/lib/ai-client";
import {
  PROFILE_LIST_FIELDS,
  PROFILE_TEXT_FIELDS,
  type ComposeRequest,
  type ProfileFields,
} from "@/lib/ai-contract";
import { loadComposerSession, saveComposerSession } from "@/lib/composer-session";
import { MESSAGE_TYPE_LABELS } from "@/lib/labels";
import { AI_LIMITS } from "@/lib/limits";
import { analyzeDraft } from "@/lib/quality";
import { MESSAGE_TYPES, type MessageType, type Workspace, type WritingProfile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { saveDraft, updateSettings } from "@/lib/workspace-actions";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";
import { DraftPanel, type DraftState } from "./draft-panel";

type VoiceSource = "profile" | "samples";

export function ComposerView() {
  const hydrated = useHydrated();
  const workspace = useWorkspace();
  const params = useSearchParams();

  if (!hydrated) return <ComposerSkeleton />;
  if (workspace.prospects.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Users}
          title="Add a prospect first"
          action={
            <ButtonLink href="/prospects" variant="primary">
              Go to Prospects
            </ButtonLink>
          }
        >
          Drafts are written for a specific person, using the research notes you&rsquo;ve added.
        </EmptyState>
      </Card>
    );
  }
  // Mounted only after hydration, so its initial state reads real browser data.
  return <Composer workspace={workspace} initialProspectId={params.get("prospect")} />;
}

export function ComposerSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]" aria-busy="true">
      <Skeleton className="h-96" />
      <Skeleton className="h-96" />
    </div>
  );
}

function pickProfile(profile: WritingProfile): ProfileFields {
  const out = {} as ProfileFields;
  for (const k of PROFILE_TEXT_FIELDS) out[k] = profile[k];
  for (const k of PROFILE_LIST_FIELDS) out[k] = profile[k];
  return out;
}

function Composer({
  workspace,
  initialProspectId,
}: {
  workspace: Workspace;
  initialProspectId: string | null;
}) {
  const { prospects, samples, profile, settings, drafts } = workspace;
  const aiStatus = useAiStatus();
  const approvedProfile = profile?.approved ? profile : null;

  // In-progress work from earlier in this tab (restored once, on mount).
  const [session] = useState(loadComposerSession);
  const [prospectId, setProspectId] = useState(() => {
    const exists = (id: string | null | undefined): id is string => prospects.some((p) => p.id === id);
    if (exists(initialProspectId)) return initialProspectId;
    return exists(session?.prospectId) ? session.prospectId : "";
  });
  const [messageType, setMessageType] = useState<MessageType>(
    session?.messageType ?? settings.defaultMessageType,
  );
  const [voice, setVoice] = useState<VoiceSource>(
    session?.voice ?? (approvedProfile ? "profile" : "samples"),
  );
  const [objective, setObjective] = useState(session?.objective ?? "");
  const [previousMessage, setPreviousMessage] = useState(session?.previousMessage ?? "");
  const [sender, setSender] = useState({
    senderName: settings.senderName,
    senderRole: settings.senderRole,
    companyName: settings.companyName,
    valueProposition: settings.valueProposition,
  });
  const [errors, setErrors] = useState<{ prospect?: string; objective?: string }>({});

  const [draft, setDraft] = useState<DraftState | null>(session?.draft ?? null);
  const [savedId, setSavedId] = useState<string | null>(() =>
    session?.savedId && drafts.some((d) => d.id === session.savedId) ? session.savedId : null,
  );
  const [generating, setGenerating] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    saveComposerSession({ prospectId, messageType, voice, objective, previousMessage, savedId, draft });
  }, [prospectId, messageType, voice, objective, previousMessage, savedId, draft]);

  const prospect = prospects.find((p) => p.id === prospectId);
  const draftProspect = prospects.find((p) => p.id === draft?.context.prospectId);
  const sortedProspects = useMemo(
    () => [...prospects].sort((a, b) => a.name.localeCompare(b.name)),
    [prospects],
  );
  const effectiveVoice: VoiceSource = voice === "profile" && approvedProfile ? "profile" : "samples";
  const { payload: samplePayload, omitted } = selectSamples(samples);
  const hasVoice = samples.length > 0 || approvedProfile !== null;
  const demo = settings.demoMode;
  const available = canGenerate(aiStatus, demo);

  const issues = useMemo(
    () =>
      draft
        ? analyzeDraft({
            body: draft.body,
            subject: draft.subject,
            messageType: draft.context.messageType,
            prospect: draftProspect,
            profile: approvedProfile,
          })
        : [],
    [draft, draftProspect, approvedProfile],
  );

  const savedDraft = savedId ? drafts.find((d) => d.id === savedId) : undefined;
  const saveState: "unsaved" | "saved" | "changed" = !savedDraft
    ? "unsaved"
    : savedDraft.body === draft?.body && (savedDraft.subject ?? "") === draft?.subject
      ? "saved"
      : "changed";

  const persistSender = () =>
    updateSettings({
      senderName: sender.senderName.trim(),
      senderRole: sender.senderRole.trim(),
      companyName: sender.companyName.trim(),
      valueProposition: sender.valueProposition.trim(),
    });

  const generate = async (regenerate: boolean) => {
    if (generating) return;
    setConfirmRegenerate(false);
    const nextErrors: typeof errors = {};
    if (!prospect) nextErrors.prospect = "Choose a prospect.";
    if (!objective.trim()) nextErrors.objective = "Describe what this message should achieve.";
    setErrors(nextErrors);
    if (!prospect || nextErrors.objective) {
      document.getElementById(nextErrors.prospect ? "composer-prospect" : "composer-objective")?.focus();
      return;
    }

    persistSender();
    const context = { prospectId: prospect.id, messageType, objective: objective.trim() };
    const request: ComposeRequest = {
      messageType,
      objective: context.objective,
      prospect: {
        name: prospect.name,
        title: prospect.title,
        company: prospect.company,
        website: prospect.website,
        researchNotes: prospect.researchNotes,
        painPoints: prospect.painPoints,
      },
      sender: {
        name: sender.senderName.trim(),
        role: sender.senderRole.trim(),
        company: sender.companyName.trim(),
        offer: sender.valueProposition.trim(),
      },
      profile: effectiveVoice === "profile" && approvedProfile ? pickProfile(approvedProfile) : null,
      samples: samplePayload,
      previousMessage: messageType === "follow_up" ? previousMessage.trim() : "",
      avoidDraft: regenerate && draft ? draft.body : "",
    };

    setGenerating(true);
    setRequestError(null);
    setAnnouncement("Writing draft…");
    const result = await runCompose(request, demo);
    setGenerating(false);
    if (!result.ok) {
      setAnnouncement("");
      setRequestError(result.message);
      return;
    }
    setAnnouncement(`Draft ready for ${prospect.name}. It appears in the Draft section.`);
    const subject = result.data.subject ?? "";
    setDraft({
      subject,
      body: result.data.body,
      personalization: result.data.personalization,
      generated: { subject, body: result.data.body },
      demo,
      context,
    });
    setSavedId(null);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void generate(false);
  };

  const onRegenerate = () => {
    const edited =
      draft && (draft.body !== draft.generated.body || draft.subject !== draft.generated.subject);
    if (edited && saveState !== "saved") setConfirmRegenerate(true);
    else void generate(true);
  };

  const onSave = () => {
    if (!draft || saveState === "saved") return;
    const id = saveDraft(
      {
        prospectId: draft.context.prospectId,
        messageType: draft.context.messageType,
        objective: draft.context.objective,
        subject: draft.context.messageType === "linkedin" ? undefined : draft.subject.trim(),
        body: draft.body.trim(),
      },
      savedId ?? undefined,
    );
    setSavedId(id);
    setDraft((d) => (d ? { ...d, body: d.body.trim(), subject: d.subject.trim() } : d));
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[340px_1fr]">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label="Message settings">
        <Field id="composer-prospect" label="Prospect" error={errors.prospect} required>
          {(p) => (
            <Select
              {...p}
              className="w-full"
              value={prospectId}
              onChange={(e) => {
                setProspectId(e.target.value);
                setErrors((er) => ({ ...er, prospect: undefined }));
              }}
            >
              <option value="">Choose a prospect…</option>
              {sortedProspects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.company ? ` · ${p.company}` : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {prospect && (
          <div className="-mt-3 rounded-md border border-border bg-surface px-3 py-2 text-[12px] text-fg-muted">
            <p>{[prospect.title, prospect.company].filter(Boolean).join(" · ") || "No title or company"}</p>
            {prospect.researchNotes || prospect.painPoints ? (
              <p className="mt-1 line-clamp-2 text-fg-subtle">
                {prospect.researchNotes || prospect.painPoints}
              </p>
            ) : (
              <p className="mt-1 flex items-start gap-1.5 text-fg-subtle">
                <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                No research notes. The draft will stay general rather than invent details.
              </p>
            )}
          </div>
        )}

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-fg">Message type</legend>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-border bg-surface-muted p-0.5">
            {MESSAGE_TYPES.map((t) => (
              <label
                key={t}
                className={cn(
                  "cursor-pointer rounded-[5px] px-2 py-1.5 text-center text-[12px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                  messageType === t ? "bg-surface font-medium text-fg shadow-sm" : "text-fg-muted hover:text-fg",
                )}
              >
                <input
                  type="radio"
                  name="message-type"
                  value={t}
                  checked={messageType === t}
                  onChange={() => setMessageType(t)}
                  className="sr-only"
                />
                {MESSAGE_TYPE_LABELS[t].replace(" message", "").replace(" email", "")}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-fg">Writing voice</legend>
          <div className="flex flex-col gap-1.5">
            <VoiceOption
              checked={effectiveVoice === "profile"}
              disabled={!approvedProfile}
              onChange={() => setVoice("profile")}
              title="Approved profile + samples"
              detail={
                approvedProfile ? (
                  `Your profile and ${samplePayload.length} ${samplePayload.length === 1 ? "sample" : "samples"}`
                ) : (
                  <>
                    {profile ? "Your profile needs approval. " : "No profile yet. "}
                    <Link href="/voice" className="text-accent hover:underline">
                      Go to My Voice
                    </Link>
                  </>
                )
              }
            />
            <VoiceOption
              checked={effectiveVoice === "samples"}
              disabled={samples.length === 0}
              onChange={() => setVoice("samples")}
              title="Samples only"
              detail={
                samples.length
                  ? `${samplePayload.length} ${samplePayload.length === 1 ? "sample" : "samples"}${omitted ? ` (${omitted} older left out)` : ""}`
                  : "No samples yet"
              }
            />
          </div>
        </fieldset>

        <Field
          id="composer-objective"
          label="Objective"
          required
          error={errors.objective}
          hint="What should this message achieve? Be specific about the ask."
          counter={{ value: objective.length, max: AI_LIMITS.objective }}
        >
          {(p) => (
            <Textarea
              {...p}
              rows={3}
              maxLength={AI_LIMITS.objective}
              value={objective}
              onChange={(e) => {
                setObjective(e.target.value);
                setErrors((er) => ({ ...er, objective: undefined }));
              }}
              placeholder="Book a 20-minute call about shortening ramp time for new SDRs"
            />
          )}
        </Field>

        {messageType === "follow_up" && (
          <Field
            id="composer-previous"
            label="Your previous message"
            hint="Optional. Paste what you sent so the follow-up builds on it."
            counter={{ value: previousMessage.length, max: AI_LIMITS.previousMessage }}
          >
            {(p) => (
              <Textarea
                {...p}
                rows={4}
                maxLength={AI_LIMITS.previousMessage}
                value={previousMessage}
                onChange={(e) => setPreviousMessage(e.target.value)}
              />
            )}
          </Field>
        )}

        <details className="group rounded-md border border-border bg-surface">
          <summary className="cursor-pointer list-none px-3 py-2 text-[13px] font-medium text-fg marker:hidden">
            <span className="flex items-center justify-between">
              About you and your offer
              <span className="text-[12px] font-normal text-fg-subtle">
                {sender.valueProposition.trim() ? "Filled in" : "Recommended"}
              </span>
            </span>
          </summary>
          <div className="flex flex-col gap-3 border-t border-border px-3 py-3">
            <p className="text-[12px] text-fg-subtle">
              Drafts only claim what you write here. Saved in this browser.
            </p>
            {(
              [
                ["senderName", "Your name"],
                ["senderRole", "Your role"],
                ["companyName", "Your company"],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} id={`sender-${key}`} label={label}>
                {(p) => (
                  <Input
                    {...p}
                    maxLength={AI_LIMITS.senderField}
                    value={sender[key]}
                    onChange={(e) => setSender((s) => ({ ...s, [key]: e.target.value }))}
                    onBlur={persistSender}
                  />
                )}
              </Field>
            ))}
            <Field
              id="sender-valueProposition"
              label="What you offer"
              hint="Plain facts: what it does, for whom, and any results you can stand behind."
              counter={{ value: sender.valueProposition.length, max: AI_LIMITS.offer }}
            >
              {(p) => (
                <Textarea
                  {...p}
                  rows={4}
                  maxLength={AI_LIMITS.offer}
                  value={sender.valueProposition}
                  onChange={(e) => setSender((s) => ({ ...s, valueProposition: e.target.value }))}
                  onBlur={persistSender}
                />
              )}
            </Field>
          </div>
        </details>

        <div className="flex flex-col gap-2">
          <Button type="submit" variant="primary" busy={generating} disabled={!available || !hasVoice}>
            {generating ? <LoaderCircle className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
            {generating ? "Writing…" : draft ? "Write new draft" : "Write draft"}
          </Button>
          {!hasVoice && (
            <p className="text-[12px] text-fg-subtle">
              Add at least one writing sample on{" "}
              <Link href="/voice" className="text-accent hover:underline">
                My Voice
              </Link>{" "}
              so drafts sound like you.
            </p>
          )}
          <GenerationModeNote status={aiStatus} demo={demo} />
        </div>
      </form>

      <p role="status" className="sr-only">
        {announcement}
      </p>
      <section aria-labelledby="draft-heading" aria-busy={generating} className="flex min-w-0 flex-col gap-3">
        <h2 id="draft-heading" className="sr-only">
          Draft
        </h2>
        {requestError && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-subtle px-3 py-2.5 text-[13px] text-danger"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {requestError}
          </p>
        )}
        {draft ? (
          <>
            {draft.context.prospectId !== prospectId || draft.context.messageType !== messageType ? (
              <p className="text-[12px] text-fg-subtle">
                This draft was written for {draftProspect?.name ?? "a deleted prospect"} as a{" "}
                {MESSAGE_TYPE_LABELS[draft.context.messageType].toLowerCase()}. Write a new draft to
                use the current settings.
              </p>
            ) : null}
            <DraftPanel
              draft={draft}
              issues={issues}
              generating={generating}
              saveState={saveState}
              onChange={(patch) => setDraft((d) => (d ? { ...d, ...patch } : d))}
              onRegenerate={onRegenerate}
              onSave={onSave}
            />
          </>
        ) : generating ? (
          <Card className="flex flex-col gap-3 p-4" aria-label="Writing draft">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-2/3" />
          </Card>
        ) : (
          <Card>
            <EmptyState icon={PenLine} title="Your draft will appear here">
              Choose a prospect, describe the objective and select Write draft. You can edit, regenerate,
              copy and save the result.
            </EmptyState>
          </Card>
        )}
      </section>

      {confirmRegenerate && (
        <ConfirmDialog
          title="Replace your edited draft?"
          confirmLabel="Regenerate"
          onCancel={() => setConfirmRegenerate(false)}
          onConfirm={() => void generate(true)}
        >
          You&rsquo;ve edited this draft and haven&rsquo;t saved it. Regenerating replaces your edits.
        </ConfirmDialog>
      )}
    </div>
  );
}

function VoiceOption({
  checked,
  disabled,
  onChange,
  title,
  detail,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
  title: string;
  detail: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex items-start gap-2.5 rounded-md border px-3 py-2 text-[13px] transition-colors",
        checked ? "border-accent/40 bg-accent-subtle" : "border-border bg-surface",
        disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:border-border-strong",
      )}
    >
      <input
        type="radio"
        name="voice"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-0.5 accent-[var(--accent)]"
      />
      <span>
        <span className="block font-medium text-fg">{title}</span>
        <span className="block text-[12px] text-fg-muted">{detail}</span>
      </span>
    </label>
  );
}
