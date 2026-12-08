"use client";

import { BookMarked, Check, Copy, Pencil, Search, SearchX, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { MESSAGE_TYPE_LABELS } from "@/lib/labels";
import { countWords } from "@/lib/limits";
import { MESSAGE_TYPES, type Draft, type MessageType, type Prospect } from "@/lib/types";
import { formatRelative } from "@/lib/utils";
import { deleteDraft, saveDraft } from "@/lib/workspace-actions";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";
import { DraftEditDialog } from "./draft-edit-dialog";

const UNLINKED = "__unlinked";
type Sort = "newest" | "oldest";
type DialogState = { kind: "none" } | { kind: "edit"; draft: Draft } | { kind: "delete"; draft: Draft };

export function LibraryView() {
  const hydrated = useHydrated();
  const { drafts, prospects, profile } = useWorkspace();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<MessageType | "all">("all");
  const [prospectFilter, setProspectFilter] = useState<string>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const prospectById = useMemo(() => new Map(prospects.map((p) => [p.id, p])), [prospects]);
  const prospectOptions = useMemo(() => {
    const ids = new Set(drafts.map((d) => d.prospectId).filter((id): id is string => Boolean(id)));
    return prospects.filter((p) => ids.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [drafts, prospects]);
  const hasUnlinked = drafts.some((d) => !d.prospectId || !prospectById.has(d.prospectId));

  const visible = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return drafts
      .filter((d) => type === "all" || d.messageType === type)
      .filter((d) => {
        if (prospectFilter === "all") return true;
        const linked = d.prospectId && prospectById.has(d.prospectId);
        return prospectFilter === UNLINKED ? !linked : d.prospectId === prospectFilter;
      })
      .filter((d) => {
        if (!terms.length) return true;
        const name = d.prospectId ? (prospectById.get(d.prospectId)?.name ?? "") : "";
        const company = d.prospectId ? (prospectById.get(d.prospectId)?.company ?? "") : "";
        const haystack = [d.subject ?? "", d.body, d.objective, name, company].join(" ").toLowerCase();
        return terms.every((t) => haystack.includes(t));
      })
      .sort((a, b) =>
        sort === "newest" ? b.updatedAt.localeCompare(a.updatedAt) : a.updatedAt.localeCompare(b.updatedAt),
      );
  }, [drafts, type, prospectFilter, query, sort, prospectById]);

  const copy = async (draft: Draft) => {
    const text = draft.subject ? `Subject: ${draft.subject}\n\n${draft.body}` : draft.body;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(draft.id);
      setCopyFailed(false);
      setTimeout(() => setCopiedId((c) => (c === draft.id ? null : c)), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  const close = () => setDialog({ kind: "none" });
  const filtered = query.trim() !== "" || type !== "all" || prospectFilter !== "all";

  if (!hydrated) return <Skeleton className="h-72" />;
  if (drafts.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={BookMarked}
          title="No saved drafts yet"
          action={
            <ButtonLink href="/composer" variant="primary">
              Open the Composer
            </ButtonLink>
          }
        >
          Drafts you save in the Composer are kept here, ready to search, edit and copy.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-subtle"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subject, message, objective, prospect…"
            aria-label="Search drafts"
            className="pl-8"
          />
        </div>
        <div className="grid grid-cols-3 gap-2 lg:flex">
          <Select
            value={type}
            onChange={(e) => setType(e.target.value as MessageType | "all")}
            aria-label="Filter by message type"
            className="min-w-0 lg:w-40"
          >
            <option value="all">All types</option>
            {MESSAGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {MESSAGE_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
          <Select
            value={prospectFilter}
            onChange={(e) => setProspectFilter(e.target.value)}
            aria-label="Filter by prospect"
            className="min-w-0 lg:w-44"
          >
            <option value="all">All prospects</option>
            {prospectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            {hasUnlinked && <option value={UNLINKED}>No linked prospect</option>}
          </Select>
          <Select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Sort drafts"
            className="min-w-0 lg:w-40"
          >
            <option value="newest">Recently edited</option>
            <option value="oldest">Oldest first</option>
          </Select>
        </div>
      </div>

      <p className="text-[12px] text-fg-subtle" aria-live="polite">
        {filtered
          ? `Showing ${visible.length} of ${drafts.length}`
          : `${drafts.length} saved ${drafts.length === 1 ? "draft" : "drafts"}`}
      </p>
      <p role="status" className="sr-only">
        {copiedId ? "Draft copied to clipboard." : ""}
      </p>
      {copyFailed && (
        <p role="alert" className="text-[12px] text-danger">
          Couldn&rsquo;t access the clipboard. Open the draft and copy the text manually.
        </p>
      )}

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={SearchX}
            title="No matching drafts"
            action={
              <Button
                size="sm"
                onClick={() => {
                  setQuery("");
                  setType("all");
                  setProspectFilter("all");
                }}
              >
                Clear filters
              </Button>
            }
          >
            Try a different search term or filter.
          </EmptyState>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((d) => (
            <DraftCard
              key={d.id}
              draft={d}
              prospect={d.prospectId ? prospectById.get(d.prospectId) : undefined}
              copied={copiedId === d.id}
              onCopy={() => void copy(d)}
              onEdit={() => setDialog({ kind: "edit", draft: d })}
              onDelete={() => setDialog({ kind: "delete", draft: d })}
            />
          ))}
        </ul>
      )}

      {dialog.kind === "edit" && (
        <DraftEditDialog
          draft={dialog.draft}
          prospect={dialog.draft.prospectId ? prospectById.get(dialog.draft.prospectId) : undefined}
          profile={profile}
          onClose={close}
          onSave={(values) => {
            const d = dialog.draft;
            saveDraft(
              {
                prospectId: d.prospectId,
                messageType: d.messageType,
                objective: d.objective,
                subject: values.subject,
                body: values.body,
              },
              d.id,
            );
            close();
          }}
        />
      )}
      {dialog.kind === "delete" && (
        <ConfirmDialog
          title="Delete this draft?"
          confirmLabel="Delete draft"
          onCancel={close}
          onConfirm={() => {
            deleteDraft(dialog.draft.id);
            close();
          }}
        >
          {`“${dialog.draft.subject || dialog.draft.body.slice(0, 60)}${!dialog.draft.subject && dialog.draft.body.length > 60 ? "…" : ""}” will be removed from this browser. It can't be undone.`}
        </ConfirmDialog>
      )}
    </div>
  );
}

function DraftCard({
  draft,
  prospect,
  copied,
  onCopy,
  onEdit,
  onDelete,
}: {
  draft: Draft;
  prospect?: Prospect;
  copied: boolean;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const label = draft.subject || `${MESSAGE_TYPE_LABELS[draft.messageType]} draft`;
  const words = countWords(draft.body);
  return (
    <li>
      <Card>
        <div className="flex items-start justify-between gap-3 px-4 pt-3">
          <div className="min-w-0">
            <p className="text-[12px] text-fg-muted">
              <span className="font-medium text-fg-muted">{MESSAGE_TYPE_LABELS[draft.messageType]}</span>
              {" · "}
              {prospect ? (
                <>
                  {prospect.name}
                  {prospect.company ? `, ${prospect.company}` : ""}
                </>
              ) : (
                <span className="text-fg-subtle">No linked prospect</span>
              )}
            </p>
            <h3 className="mt-0.5 truncate text-sm font-medium text-fg">{label}</h3>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon" onClick={onCopy} aria-label={copied ? "Copied" : `Copy ${label}`}>
              {copied ? <Check className="text-accent" aria-hidden /> : <Copy aria-hidden />}
            </Button>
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
        <div className="px-4 py-2">
          <p className="line-clamp-3 text-[13px] leading-relaxed whitespace-pre-line text-fg-muted">
            {draft.body.replace(/\n\s*\n/g, "\n")}
          </p>
        </div>
        <p className="flex flex-wrap gap-x-3 border-t border-border px-4 py-2 text-[12px] text-fg-subtle">
          <span>
            {words} {words === 1 ? "word" : "words"}
          </span>
          <span>Edited {formatRelative(draft.updatedAt)}</span>
          {draft.objective && <span className="min-w-0 truncate">Objective: {draft.objective}</span>}
        </p>
      </Card>
    </li>
  );
}
