"use client";

import { Check, Circle, FileText, Users } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { isLive } from "@/components/ui/live-status";
import { Skeleton } from "@/components/ui/skeleton";
import { useAiStatus } from "@/lib/ai-client";
import { EXAMPLE_PROSPECT_ID } from "@/lib/demo/example-data";
import { MESSAGE_TYPE_LABELS, PROSPECT_STATUS_LABELS } from "@/lib/labels";
import { analysisReadiness } from "@/lib/limits";
import type { Workspace } from "@/lib/types";
import { formatRelative } from "@/lib/utils";
import { loadSampleWorkspace, updateSettings } from "@/lib/workspace-actions";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";

const RECENT_LIMIT = 5;

const byUpdatedDesc = (a: { updatedAt: string }, b: { updatedAt: string }) =>
  b.updatedAt.localeCompare(a.updatedAt);

function profileStatus(ws: Workspace): { value: string; hint: string } {
  if (!ws.profile) {
    return {
      value: "Not created",
      hint: analysisReadiness(ws.samples).ready
        ? "Enough samples to analyze"
        : "Needs more writing samples",
    };
  }
  return ws.profile.approved
    ? { value: "Approved", hint: `Updated ${formatRelative(ws.profile.updatedAt)}` }
    : { value: "Needs review", hint: "Review and approve before generating" };
}

export function OverviewDashboard() {
  const hydrated = useHydrated();
  const ws = useWorkspace();

  if (!hydrated) return <OverviewSkeleton />;

  const contacted = ws.prospects.filter((p) => p.status === "contacted").length;
  const replied = ws.prospects.filter((p) => p.status === "replied").length;
  const profile = profileStatus(ws);

  const metrics = [
    {
      label: "Prospects",
      value: String(ws.prospects.length),
      hint: `${contacted} contacted · ${replied} replied`,
    },
    {
      label: "Saved drafts",
      value: String(ws.drafts.length),
      hint: plural(new Set(ws.drafts.map((d) => d.prospectId).filter(Boolean)).size, "prospect") + " covered",
    },
    {
      label: "Writing samples",
      value: String(ws.samples.length),
      hint: `${plural(analysisReadiness(ws.samples).words, "word")} of reference`,
    },
    { label: "Voice profile", value: profile.value, hint: profile.hint },
  ];

  const prospectName = new Map(ws.prospects.map((p) => [p.id, p.name]));
  const recentProspects = [...ws.prospects].sort(byUpdatedDesc).slice(0, RECENT_LIMIT);
  const recentDrafts = [...ws.drafts].sort(byUpdatedDesc).slice(0, RECENT_LIMIT);

  return (
    <div className="flex flex-col gap-6">
      <GettingStarted ws={ws} />
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="bg-surface px-4 py-3.5">
            <dt className="text-[12px] text-fg-muted">{m.label}</dt>
            <dd className="mt-1 text-lg font-semibold tracking-tight text-fg">{m.value}</dd>
            <dd className="mt-0.5 truncate text-[12px] text-fg-subtle">{m.hint}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recently edited prospects" />
          {recentProspects.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No prospects yet"
              action={<SectionLink href="/prospects">Go to Prospects</SectionLink>}
            >
              Prospects you add, with your own research notes, will appear here.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {recentProspects.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-fg">{p.name}</p>
                    <p className="truncate text-[12px] text-fg-muted">
                      {[p.title, p.company].filter(Boolean).join(" · ") || "No company"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-[12px] text-fg-subtle">
                    <p>{PROSPECT_STATUS_LABELS[p.status]}</p>
                    <p>{formatRelative(p.updatedAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent drafts"
            action={ws.drafts.length > 0 ? <SectionLink href="/library">View all</SectionLink> : undefined}
          />
          {recentDrafts.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No saved drafts yet"
              action={<SectionLink href="/composer">Go to Composer</SectionLink>}
            >
              Drafts you save from the Composer will appear here.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {recentDrafts.map((d) => (
                <li key={d.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-3 text-[12px] text-fg-muted">
                    <span className="truncate">
                      {MESSAGE_TYPE_LABELS[d.messageType]}
                      {" · "}
                      {(d.prospectId && prospectName.get(d.prospectId)) || "No prospect"}
                    </span>
                    <span className="shrink-0 text-fg-subtle">{formatRelative(d.updatedAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-fg">
                    {d.subject || d.body.split("\n")[0] || "Untitled draft"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;
}

function GettingStarted({ ws }: { ws: Workspace }) {
  const aiStatus = useAiStatus();
  // Runs before the link navigates. Demo mode is switched on only when the server
  // has confirmed live AI is unavailable; while the status is still loading, the
  // Composer's own note offers demo mode if it turns out to be needed.
  const trySampleData = () => {
    loadSampleWorkspace();
    const unavailable =
      aiStatus.state === "error" || (aiStatus.state === "ready" && !isLive(aiStatus));
    if (unavailable) updateSettings({ demoMode: true });
  };
  const steps = [
    { done: analysisReadiness(ws.samples).ready, label: "Add a few writing samples", href: "/voice" },
    { done: Boolean(ws.profile?.approved), label: "Analyze and approve your writing profile", href: "/voice" },
    { done: ws.prospects.length > 0, label: "Add a prospect with your research notes", href: "/prospects" },
    { done: ws.drafts.length > 0, label: "Write and save a draft", href: "/composer" },
  ];
  if (steps.every((s) => s.done)) return null;
  const isEmpty = ws.prospects.length === 0 && ws.samples.length === 0 && ws.drafts.length === 0;

  return (
    <Card>
      <CardHeader title="Getting started" />
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
        <ol className="flex flex-col gap-2">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2 text-[13px]">
              {step.done ? (
                <Check className="size-4 shrink-0 text-accent" aria-hidden />
              ) : (
                <Circle className="size-4 shrink-0 text-fg-subtle" aria-hidden />
              )}
              {step.done ? (
                <span className="text-fg-subtle line-through decoration-fg-subtle/50">{step.label}</span>
              ) : (
                <Link href={step.href} className="text-fg hover:text-accent">
                  {step.label}
                </Link>
              )}
              <span className="sr-only">{step.done ? "(done)" : "(to do)"}</span>
            </li>
          ))}
        </ol>
        {isEmpty && (
          <div className="flex flex-col gap-2 rounded-md bg-surface-muted p-3 text-[12px] text-fg-muted sm:max-w-64">
            <p>
              Just exploring? Load fictional writing samples, a voice profile and three prospects, then
              open a prefilled draft. You can remove the examples in Settings.
            </p>
            <ButtonLink
              size="sm"
              variant="primary"
              href={`/composer?prospect=${EXAMPLE_PROSPECT_ID}`}
              onClick={trySampleData}
              className="self-start"
            >
              Try with sample data
            </ButtonLink>
          </div>
        )}
      </div>
    </Card>
  );
}

function SectionLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-[13px] font-medium text-accent hover:text-accent-hover">
      {children} →
    </Link>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading workspace">
      <Skeleton className="h-[86px]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
