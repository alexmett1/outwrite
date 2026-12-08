"use client";

import { CircleAlert, Lightbulb } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { MESSAGE_TYPE_LABELS } from "@/lib/labels";
import { countWords } from "@/lib/limits";
import { analyzeDraft, LENGTH_TARGETS } from "@/lib/quality";
import type { Draft, Prospect, WritingProfile } from "@/lib/types";

export function DraftEditDialog({
  draft,
  prospect,
  profile,
  onSave,
  onClose,
}: {
  draft: Draft;
  prospect?: Prospect;
  profile: WritingProfile | null;
  onSave: (values: { subject?: string; body: string }) => void;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState(draft.subject ?? "");
  const [body, setBody] = useState(draft.body);
  const [error, setError] = useState<string | null>(null);
  const isEmail = draft.messageType !== "linkedin";
  const issues = useMemo(
    () =>
      analyzeDraft({
        body,
        subject,
        messageType: draft.messageType,
        prospect,
        profile: profile?.approved ? profile : null,
      }),
    [body, subject, draft.messageType, prospect, profile],
  );
  const target = LENGTH_TARGETS[draft.messageType];
  const words = countWords(body);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!body.trim()) {
      setError("The message can't be empty.");
      document.getElementById("edit-body")?.focus();
      return;
    }
    onSave({ subject: isEmail ? subject.trim() : undefined, body: body.trim() });
  };

  return (
    <Dialog
      title="Edit draft"
      description={`${MESSAGE_TYPE_LABELS[draft.messageType]}${prospect ? ` for ${prospect.name}` : ""}`}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="draft-edit-form">
            Save changes
          </Button>
        </>
      }
    >
      <form id="draft-edit-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {isEmail && (
          <Field id="edit-subject" label="Subject">
            {(p) => <Input {...p} value={subject} onChange={(e) => setSubject(e.target.value)} />}
          </Field>
        )}
        <Field
          id="edit-body"
          label="Message"
          error={error ?? undefined}
          hint={`${words} ${words === 1 ? "word" : "words"} · target ${target.min}–${target.max}`}
        >
          {(p) => (
            <Textarea
              {...p}
              data-autofocus
              rows={12}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setError(null);
              }}
            />
          )}
        </Field>
        {issues.length > 0 && (
          <ul className="flex flex-col gap-1.5 rounded-md border border-border bg-bg p-3" aria-label="Writing feedback">
            {issues.map((issue) => (
              <li key={issue.id} className="flex items-start gap-2 text-[12px] text-fg-muted">
                {issue.severity === "warning" ? (
                  <CircleAlert className="mt-px size-3.5 shrink-0 text-danger" aria-label="Warning" />
                ) : (
                  <Lightbulb className="mt-px size-3.5 shrink-0 text-fg-subtle" aria-label="Suggestion" />
                )}
                {issue.message}
              </li>
            ))}
          </ul>
        )}
      </form>
    </Dialog>
  );
}
