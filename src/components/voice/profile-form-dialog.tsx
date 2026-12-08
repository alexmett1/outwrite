"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { PROFILE_LIST_FIELDS, PROFILE_TEXT_FIELDS, type ProfileFields } from "@/lib/ai-contract";
import { AI_LIMITS } from "@/lib/limits";
import type { WritingProfile } from "@/lib/types";
import { PROFILE_FIELD_LABELS } from "./profile-labels";

type FormValues = Record<keyof ProfileFields, string>;

const toLines = (list: string[]) => list.join("\n");
const fromLines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, AI_LIMITS.profileListItems)
    .map((l) => l.slice(0, AI_LIMITS.profileListItem));

export function ProfileFormDialog({
  profile,
  onSave,
  onClose,
}: {
  profile: WritingProfile;
  onSave: (fields: ProfileFields) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<FormValues>(() => {
    const v = {} as FormValues;
    for (const k of PROFILE_TEXT_FIELDS) v[k] = profile[k];
    for (const k of PROFILE_LIST_FIELDS) v[k] = toLines(profile[k]);
    return v;
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const fields = {} as ProfileFields;
    for (const k of PROFILE_TEXT_FIELDS) fields[k] = values[k].trim();
    for (const k of PROFILE_LIST_FIELDS) fields[k] = fromLines(values[k]);
    onSave(fields);
  };

  return (
    <Dialog
      title="Edit writing profile"
      description="Describe how you write, in your own words. Drafts follow this profile closely."
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="profile-form">
            Save profile
          </Button>
        </>
      }
    >
      <form id="profile-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {PROFILE_TEXT_FIELDS.map((k, i) => (
          <Field
            key={k}
            id={`profile-${k}`}
            label={PROFILE_FIELD_LABELS[k]}
            counter={{ value: values[k].length, max: AI_LIMITS.profileField }}
          >
            {(p) => (
              <Textarea
                {...p}
                {...(i === 0 ? { "data-autofocus": true } : {})}
                rows={3}
                maxLength={AI_LIMITS.profileField}
                value={values[k]}
                onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
              />
            )}
          </Field>
        ))}
        {PROFILE_LIST_FIELDS.map((k) => (
          <Field
            key={k}
            id={`profile-${k}`}
            label={PROFILE_FIELD_LABELS[k]}
            hint={`One per line, up to ${AI_LIMITS.profileListItems}.`}
          >
            {(p) => (
              <Textarea
                {...p}
                rows={5}
                value={values[k]}
                onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
              />
            )}
          </Field>
        ))}
      </form>
    </Dialog>
  );
}
