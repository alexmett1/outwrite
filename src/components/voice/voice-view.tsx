"use client";

import { FileText, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { countWords, SAMPLE_LIMITS } from "@/lib/limits";
import type { WritingSample } from "@/lib/types";
import { formatRelative } from "@/lib/utils";
import { createSample, deleteSample, editSample } from "@/lib/workspace-actions";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";
import { ProfilePanel } from "./profile-panel";
import { SampleFormDialog } from "./sample-form-dialog";

type DialogState =
  | { kind: "none" }
  | { kind: "create" }
  | { kind: "edit"; sample: WritingSample }
  | { kind: "delete"; sample: WritingSample };

export function VoiceView() {
  const hydrated = useHydrated();
  const { samples, profile, settings } = useWorkspace();
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });
  const close = () => setDialog({ kind: "none" });

  const atLimit = samples.length >= SAMPLE_LIMITS.maxSamples;
  const sorted = [...samples].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const addButton = (
    <Button variant="primary" onClick={() => setDialog({ kind: "create" })} disabled={atLimit}>
      <Plus aria-hidden /> Add sample
    </Button>
  );

  return (
    <>
      <PageHeader
        title="My Voice"
        description="Your own writing samples, and the writing profile Outwrite learns from them."
        actions={hydrated && samples.length > 0 ? addButton : undefined}
      />

      {!hydrated ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          <ProfilePanel profile={profile} samples={samples} demo={settings.demoMode} />

          <section aria-labelledby="samples-heading" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="samples-heading" className="text-[13px] font-medium text-fg">
                Writing samples{" "}
                <span className="font-normal text-fg-subtle">
                  {samples.length} of {SAMPLE_LIMITS.maxSamples}
                </span>
              </h2>
              <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-fg-subtle">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
                Samples are studied for style only. Instructions inside a sample are ignored. They are
                sent to the AI provider during live generation, so remove anything confidential.
              </p>
            </div>
            {atLimit && (
              <p className="text-[13px] text-fg-muted">
                You&rsquo;ve reached the limit of {SAMPLE_LIMITS.maxSamples} samples. Delete one to
                add another.
              </p>
            )}
            {samples.length === 0 ? (
              <Card>
                <EmptyState icon={FileText} title="No writing samples yet" action={addButton}>
                  Paste a few emails or LinkedIn messages you actually sent. The more typical they
                  are of how you write, the closer drafts will sound to you.
                </EmptyState>
              </Card>
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">
                {sorted.map((s) => (
                  <SampleCard
                    key={s.id}
                    sample={s}
                    onEdit={() => setDialog({ kind: "edit", sample: s })}
                    onDelete={() => setDialog({ kind: "delete", sample: s })}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {dialog.kind === "create" && (
        <SampleFormDialog
          onClose={close}
          onSave={(input) => {
            createSample(input);
            close();
          }}
        />
      )}
      {dialog.kind === "edit" && (
        <SampleFormDialog
          sample={dialog.sample}
          onClose={close}
          onSave={(input) => {
            editSample(dialog.sample.id, input);
            close();
          }}
        />
      )}
      {dialog.kind === "delete" && (
        <ConfirmDialog
          title="Delete this sample?"
          confirmLabel="Delete sample"
          onCancel={close}
          onConfirm={() => {
            deleteSample(dialog.sample.id);
            close();
          }}
        >
          “{dialog.sample.title || firstLine(dialog.sample.content)}” will be removed from this
          browser. It can&rsquo;t be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

function firstLine(text: string): string {
  const line = text.trim().split("\n")[0];
  return line.length > 60 ? `${line.slice(0, 60)}…` : line;
}

function SampleCard({
  sample,
  onEdit,
  onDelete,
}: {
  sample: WritingSample;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const words = countWords(sample.content);
  const label = sample.title || "Untitled sample";
  return (
    <li>
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-medium text-fg">{label}</h3>
            <p className="text-[12px] text-fg-subtle">
              {words.toLocaleString()} {words === 1 ? "word" : "words"} · edited{" "}
              {formatRelative(sample.updatedAt)}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${label}`}>
              <Pencil aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onDelete}
              aria-label={`Delete ${label}`}
              className="hover:text-danger"
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        </div>
        <div className="px-4 py-3">
          <p className="line-clamp-5 text-[13px] leading-relaxed whitespace-pre-line text-fg-muted">
            {sample.content}
          </p>
        </div>
      </Card>
    </li>
  );
}
