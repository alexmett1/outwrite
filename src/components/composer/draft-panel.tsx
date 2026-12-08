"use client";

import {
  Check,
  CircleAlert,
  Copy,
  Lightbulb,
  LoaderCircle,
  RefreshCw,
  Save,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { countWords } from "@/lib/limits";
import { LENGTH_TARGETS, LINKEDIN_CHAR_LIMIT, type QualityIssue } from "@/lib/quality";
import type { MessageType } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DraftState {
  subject: string;
  body: string;
  personalization: string[];
  /** What the AI returned, to detect user edits before regenerating. */
  generated: { subject: string; body: string };
  /** Written by demo mode's local templates rather than the AI. */
  demo: boolean;
  /** Inputs at generation time, so saving uses what the draft was written for. */
  context: { prospectId: string; messageType: MessageType; objective: string };
}

export function DraftPanel({
  draft,
  issues,
  generating,
  saveState,
  onChange,
  onRegenerate,
  onSave,
}: {
  draft: DraftState;
  issues: QualityIssue[];
  generating: boolean;
  saveState: "unsaved" | "saved" | "changed";
  onChange: (patch: Partial<Pick<DraftState, "subject" | "body">>) => void;
  onRegenerate: () => void;
  onSave: () => void;
}) {
  const [copied, setCopied] = useState<"body" | "subject" | null>(null);
  const [copyError, setCopyError] = useState(false);
  const type = draft.context.messageType;
  const isEmail = type !== "linkedin";
  const words = countWords(draft.body);
  const chars = draft.body.length;
  const target = LENGTH_TARGETS[type];

  const copy = async (what: "body" | "subject") => {
    try {
      await navigator.clipboard.writeText(what === "body" ? draft.body : draft.subject);
      setCopied(what);
      setCopyError(false);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 2000);
    } catch {
      setCopyError(true);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-col gap-4 p-4">
          {draft.demo && (
            <p className="rounded-md bg-surface-muted px-3 py-2 text-[12px] text-fg-muted">
              <span className="font-medium text-fg">Template draft (demo mode).</span> Assembled on this
              device from your notes, samples and offer. It reads more mechanically than an AI draft,
              so edit it before use.
            </p>
          )}
          {isEmail && (
            <Field id="draft-subject" label="Subject">
              {(p) => (
                <div className="flex gap-2">
                  <Input
                    {...p}
                    value={draft.subject}
                    onChange={(e) => onChange({ subject: e.target.value })}
                    disabled={generating}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0"
                    onClick={() => copy("subject")}
                    aria-label="Copy subject"
                    disabled={generating}
                  >
                    {copied === "subject" ? <Check aria-hidden /> : <Copy aria-hidden />}
                  </Button>
                </div>
              )}
            </Field>
          )}
          <Field id="draft-body" label="Message">
            {(p) => (
              <Textarea
                {...p}
                rows={14}
                value={draft.body}
                onChange={(e) => onChange({ body: e.target.value })}
                disabled={generating}
                className="font-[inherit] text-[14px] leading-relaxed"
              />
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <p className="text-[12px] text-fg-subtle tabular-nums">
              <span className={cn(words > target.max && "text-danger")}>
                {words} {words === 1 ? "word" : "words"}
              </span>
              {" · target "}
              {target.min}–{target.max}
              {type === "linkedin" && (
                <span className={cn(chars > LINKEDIN_CHAR_LIMIT && "text-danger")}>
                  {" · "}
                  {chars}/{LINKEDIN_CHAR_LIMIT} characters
                </span>
              )}
            </p>
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              <Button onClick={() => copy("body")} disabled={generating || !draft.body.trim()}>
                {copied === "body" ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied === "body" ? "Copied" : "Copy message"}
              </Button>
              <Button onClick={onRegenerate} busy={generating}>
                {generating ? <LoaderCircle className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                Regenerate
              </Button>
              <Button
                variant="primary"
                onClick={onSave}
                // Stays enabled when saved, so keyboard focus isn't dropped; saving again is a no-op.
                disabled={generating || !draft.body.trim()}
              >
                {saveState === "saved" ? <Check aria-hidden /> : <Save aria-hidden />}
                {saveState === "saved" ? "Saved" : saveState === "changed" ? "Save changes" : "Save draft"}
              </Button>
            </div>
          </div>
          <p role="status" className="sr-only">
            {copied ? `${copied === "subject" ? "Subject" : "Message"} copied to clipboard.` : ""}
          </p>
          {copyError && (
            <p role="alert" className="text-[12px] text-danger">
              Couldn&rsquo;t access the clipboard. Select the text and copy it manually.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <div className="border-b border-border px-4 py-2.5">
          <h3 className="text-[13px] font-medium text-fg">Writing feedback</h3>
        </div>
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-3 text-[13px] text-fg-muted">
            <Check className="size-4 text-accent" aria-hidden />
            No issues found. Read it once more as the recipient before sending.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {issues.map((issue) => (
              <li key={issue.id} className="flex items-start gap-2.5 px-4 py-2.5 text-[13px]">
                {issue.severity === "warning" ? (
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Warning" />
                ) : (
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-label="Suggestion" />
                )}
                <span className="text-fg-muted">{issue.message}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="border-b border-border px-4 py-2.5">
          <h3 className="text-[13px] font-medium text-fg">Details used from your notes</h3>
        </div>
        <div className="px-4 py-3 text-[13px]">
          {draft.personalization.length ? (
            <ul className="flex list-disc flex-col gap-1 pl-4 text-fg-muted">
              {draft.personalization.map((p) => (
                <li key={p}>{draft.demo ? p : `“${p}”`}</li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted">
              {draft.demo
                ? "No prospect-specific details were used beyond name, role and company. Add research notes to the prospect for stronger personalization."
                : "No passage could be matched word for word to your notes. Read the message to check which details it uses."}
            </p>
          )}
          <p className="mt-3 flex items-start gap-1.5 text-[12px] text-fg-subtle">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {draft.demo
              ? "Taken directly from your prospect notes by the template."
              : "Passages of the generated message that draw on your notes. Still check every claim against what you know before sending."}
          </p>
        </div>
      </Card>
    </div>
  );
}
