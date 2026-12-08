"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PROSPECT_STATUS_LABELS } from "@/lib/labels";
import { PROSPECT_LIMITS } from "@/lib/limits";
import { PROSPECT_STATUSES, type Prospect, type ProspectStatus } from "@/lib/types";
import { validateProspect, type FieldErrors, type ProspectInput } from "@/lib/validation";

const EMPTY: ProspectInput = {
  name: "",
  title: "",
  company: "",
  website: "",
  researchNotes: "",
  painPoints: "",
  status: "new",
};

export function ProspectFormDialog({
  prospect,
  onSave,
  onClose,
}: {
  /** Omit to create a new prospect. */
  prospect?: Prospect;
  onSave: (input: ProspectInput) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<ProspectInput>(() =>
    prospect
      ? {
          name: prospect.name,
          title: prospect.title,
          company: prospect.company,
          website: prospect.website,
          researchNotes: prospect.researchNotes,
          painPoints: prospect.painPoints,
          status: prospect.status,
        }
      : EMPTY,
  );
  const [errors, setErrors] = useState<FieldErrors<keyof ProspectInput>>({});

  const set = <K extends keyof ProspectInput>(key: K, value: ProspectInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = validateProspect(values);
    if (!result.ok) {
      setErrors(result.errors);
      const firstInvalid = Object.keys(result.errors).find(
        (k) => result.errors[k as keyof ProspectInput],
      );
      if (firstInvalid) document.getElementById(`prospect-${firstInvalid}`)?.focus();
      return;
    }
    onSave(result.value);
  };

  const text = (key: "name" | "title" | "company" | "website", label: string, extra?: object) => (
    <Field id={`prospect-${key}`} label={label} error={errors[key]} required={key === "name"}>
      {(p) => (
        <Input
          {...p}
          value={values[key]}
          onChange={(e) => set(key, e.target.value)}
          maxLength={PROSPECT_LIMITS[key]}
          {...extra}
        />
      )}
    </Field>
  );

  return (
    <Dialog
      title={prospect ? "Edit prospect" : "New prospect"}
      description="Only add information you have gathered yourself. Outwrite uses it as written and never fills in research for you."
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="prospect-form">
            {prospect ? "Save changes" : "Add prospect"}
          </Button>
        </>
      }
    >
      <form id="prospect-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {text("name", "Name", { "data-autofocus": true, autoComplete: "off" })}
        {text("title", "Job title", { autoComplete: "off" })}
        {text("company", "Company", { autoComplete: "off" })}
        {text("website", "Company website", { inputMode: "url", placeholder: "acme.com" })}

        <div className="sm:col-span-2">
          <Field id="prospect-status" label="Outreach status">
            {(p) => (
              <Select
                {...p}
                value={values.status}
                onChange={(e) => set("status", e.target.value as ProspectStatus)}
                className="w-full sm:w-1/2"
              >
                {PROSPECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PROSPECT_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div className="sm:col-span-2">
          <Field
            id="prospect-researchNotes"
            label="Research notes"
            hint="Facts you have verified: recent news, posts, hiring, tools they use, mutual connections."
            error={errors.researchNotes}
            counter={{ value: values.researchNotes.length, max: PROSPECT_LIMITS.researchNotes }}
          >
            {(p) => (
              <Textarea
                {...p}
                rows={5}
                value={values.researchNotes}
                onChange={(e) => set("researchNotes", e.target.value)}
                maxLength={PROSPECT_LIMITS.researchNotes}
              />
            )}
          </Field>
        </div>

        <div className="sm:col-span-2">
          <Field
            id="prospect-painPoints"
            label="Potential pain points"
            hint="Your hypotheses. Drafts will treat these as possibilities, not facts."
            error={errors.painPoints}
            counter={{ value: values.painPoints.length, max: PROSPECT_LIMITS.painPoints }}
          >
            {(p) => (
              <Textarea
                {...p}
                rows={3}
                value={values.painPoints}
                onChange={(e) => set("painPoints", e.target.value)}
                maxLength={PROSPECT_LIMITS.painPoints}
              />
            )}
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
