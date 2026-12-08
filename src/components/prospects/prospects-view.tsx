"use client";

import { ExternalLink, Pencil, PenLine, Plus, Search, SearchX, Trash2, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PROSPECT_STATUS_LABELS } from "@/lib/labels";
import { PROSPECT_STATUSES, type Prospect, type ProspectStatus } from "@/lib/types";
import { formatRelative } from "@/lib/utils";
import { safeExternalUrl } from "@/lib/validation";
import {
  createProspect,
  deleteProspect,
  editProspect,
  setProspectStatus,
} from "@/lib/workspace-actions";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";
import { ProspectFormDialog } from "./prospect-form-dialog";

type SortKey = "updated" | "name" | "company";
type DialogState =
  | { kind: "none" }
  | { kind: "create" }
  | { kind: "edit"; prospect: Prospect }
  | { kind: "delete"; prospect: Prospect };

function matches(p: Prospect, query: string): boolean {
  if (!query) return true;
  const haystack = [p.name, p.title, p.company, p.website, p.researchNotes, p.painPoints]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}

const sorters: Record<SortKey, (a: Prospect, b: Prospect) => number> = {
  updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  name: (a, b) => a.name.localeCompare(b.name),
  company: (a, b) => (a.company || "￿").localeCompare(b.company || "￿"),
};

export function ProspectsView() {
  const hydrated = useHydrated();
  const { prospects, drafts } = useWorkspace();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ProspectStatus | "all">("all");
  const [sort, setSort] = useState<SortKey>("updated");
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });

  const visible = useMemo(
    () =>
      prospects
        .filter((p) => (status === "all" || p.status === status) && matches(p, query.trim()))
        .sort(sorters[sort]),
    [prospects, status, query, sort],
  );

  const statusCounts = useMemo(() => {
    const counts = Object.fromEntries(PROSPECT_STATUSES.map((s) => [s, 0])) as Record<
      ProspectStatus,
      number
    >;
    for (const p of prospects) counts[p.status] += 1;
    return counts;
  }, [prospects]);

  const close = () => setDialog({ kind: "none" });
  const addButton = (
    <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>
      <Plus aria-hidden /> Add prospect
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Prospects"
        description="The people you are reaching out to, with the research and pain points you have gathered yourself."
        actions={hydrated && prospects.length > 0 ? addButton : undefined}
      />

      {!hydrated ? (
        <Skeleton className="h-72" />
      ) : prospects.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="No prospects yet" action={addButton}>
            Add someone you plan to contact, along with what you know about them. Drafts are only
            as specific as the notes you provide.
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle"
                aria-hidden
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, company, notes…"
                aria-label="Search prospects"
                className="pl-8"
              />
            </div>
            <div className="flex gap-2">
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProspectStatus | "all")}
                aria-label="Filter by status"
                className="min-w-0 flex-1 sm:w-44 sm:flex-none"
              >
                <option value="all">All statuses ({prospects.length})</option>
                {PROSPECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PROSPECT_STATUS_LABELS[s]} ({statusCounts[s]})
                  </option>
                ))}
              </Select>
              <Select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                aria-label="Sort prospects"
                className="min-w-0 flex-1 sm:w-40 sm:flex-none"
              >
                <option value="updated">Recently edited</option>
                <option value="name">Name A–Z</option>
                <option value="company">Company A–Z</option>
              </Select>
            </div>
          </div>

          <p className="text-[12px] text-fg-subtle" aria-live="polite">
            {visible.length === prospects.length
              ? `${prospects.length} ${prospects.length === 1 ? "prospect" : "prospects"}`
              : `Showing ${visible.length} of ${prospects.length}`}
          </p>

          <Card>
            {visible.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No matching prospects"
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setStatus("all");
                    }}
                  >
                    Clear filters
                  </Button>
                }
              >
                Try a different search term or status.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border">
                {visible.map((p) => (
                  <ProspectRow
                    key={p.id}
                    prospect={p}
                    onEdit={() => setDialog({ kind: "edit", prospect: p })}
                    onDelete={() => setDialog({ kind: "delete", prospect: p })}
                  />
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {dialog.kind === "create" && (
        <ProspectFormDialog
          onClose={close}
          onSave={(input) => {
            createProspect(input);
            close();
          }}
        />
      )}
      {dialog.kind === "edit" && (
        <ProspectFormDialog
          prospect={dialog.prospect}
          onClose={close}
          onSave={(input) => {
            editProspect(dialog.prospect.id, input);
            close();
          }}
        />
      )}
      {dialog.kind === "delete" && (
        <ConfirmDialog
          title={`Delete ${dialog.prospect.name}?`}
          confirmLabel="Delete prospect"
          onCancel={close}
          onConfirm={() => {
            deleteProspect(dialog.prospect.id);
            close();
          }}
        >
          {deleteMessage(drafts.filter((d) => d.prospectId === dialog.prospect.id).length)}
        </ConfirmDialog>
      )}
    </>
  );
}

function deleteMessage(draftCount: number): string {
  const base = "This removes the prospect and their notes from this browser. It can’t be undone.";
  if (draftCount === 0) return base;
  return `${base} ${draftCount} saved ${draftCount === 1 ? "draft" : "drafts"} will be kept in the Library without a linked prospect.`;
}

function ProspectRow({
  prospect: p,
  onEdit,
  onDelete,
}: {
  prospect: Prospect;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const role = [p.title, p.company].filter(Boolean).join(" · ");
  const preview = p.researchNotes || p.painPoints;
  const website = safeExternalUrl(p.website);

  return (
    <li className="group flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="truncate text-left text-sm font-medium text-fg hover:underline"
          >
            {p.name}
          </button>
          {website && (
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-fg-subtle hover:text-fg"
            >
              <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">Open {p.name}&rsquo;s company website (new tab)</span>
            </a>
          )}
        </div>
        <p className="truncate text-[13px] text-fg-muted">{role || "No title or company"}</p>
        {preview ? (
          <p className="mt-1 line-clamp-1 text-[12px] text-fg-subtle">{preview}</p>
        ) : (
          <p className="mt-1 text-[12px] text-fg-subtle italic">No research notes yet</p>
        )}
      </div>

      <div className="flex items-center gap-2 sm:shrink-0">
        <Select
          value={p.status}
          onChange={(e) => setProspectStatus(p.id, e.target.value as ProspectStatus)}
          aria-label={`Status for ${p.name}`}
          className="h-7 text-[13px]"
        >
          {PROSPECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PROSPECT_STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
        <span className="w-24 text-right text-[12px] text-fg-subtle tabular-nums max-sm:mr-auto max-sm:order-first max-sm:w-auto max-sm:text-left">
          {formatRelative(p.updatedAt)}
        </span>
        <ButtonLink
          variant="ghost"
          size="icon"
          href={`/composer?prospect=${encodeURIComponent(p.id)}`}
          aria-label={`Write a message to ${p.name}`}
          title="Write a message"
        >
          <PenLine aria-hidden />
        </ButtonLink>
        <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${p.name}`}>
          <Pencil aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onDelete}
          aria-label={`Delete ${p.name}`}
          className="hover:text-danger"
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
    </li>
  );
}
