"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { countWords, SAMPLE_LIMITS } from "@/lib/limits";
import type { WritingSample } from "@/lib/types";
import { validateSample, type FieldErrors, type SampleInput } from "@/lib/validation";

export function SampleFormDialog({
  sample,
  onSave,
  onClose,
}: {
  sample?: WritingSample;
  onSave: (input: SampleInput) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<SampleInput>({
    title: sample?.title ?? "",
    content: sample?.content ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors<keyof SampleInput>>({});
  const words = countWords(values.content);

  const set = (key: keyof SampleInput, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = validateSample(values);
    if (!result.ok) {
      setErrors(result.errors);
      document.getElementById(result.errors.content ? "sample-content" : "sample-title")?.focus();
      return;
    }
    onSave(result.value);
  };

  return (
    <Dialog
      title={sample ? "Edit writing sample" : "New writing sample"}
      description="Paste an email or message you wrote and sent yourself. Remove anything confidential first."
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="sample-form">
            {sample ? "Save changes" : "Add sample"}
          </Button>
        </>
      }
    >
      <form id="sample-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          id="sample-title"
          label="Label"
          hint="Optional. Helps you tell samples apart, e.g. “Follow-up after demo”."
          error={errors.title}
        >
          {(p) => (
            <Input
              {...p}
              value={values.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={SAMPLE_LIMITS.title}
              autoComplete="off"
            />
          )}
        </Field>
        <Field
          id="sample-content"
          label="Your writing"
          required
          error={errors.content}
          hint={`${words.toLocaleString()} ${words === 1 ? "word" : "words"}`}
          counter={{ value: values.content.length, max: SAMPLE_LIMITS.content }}
        >
          {(p) => (
            <Textarea
              {...p}
              data-autofocus
              rows={12}
              value={values.content}
              onChange={(e) => set("content", e.target.value)}
              maxLength={SAMPLE_LIMITS.content}
              placeholder={"Hi Jordan,\n\nSaw your team is hiring three SDRs in Austin…"}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
