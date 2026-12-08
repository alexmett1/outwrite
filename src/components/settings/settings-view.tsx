"use client";

import { Check, Download, FileJson, FileSpreadsheet, RotateCcw, Upload } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useAiStatus } from "@/lib/ai-client";
import {
  dateStamp,
  downloadFile,
  MAX_IMPORT_BYTES,
  parseBackup,
  prospectsToCsv,
  serializeBackup,
} from "@/lib/backup";
import { DEMO_PREFIX } from "@/lib/demo/example-data";
import { MESSAGE_TYPE_LABELS } from "@/lib/labels";
import { AI_LIMITS } from "@/lib/limits";
import { MESSAGE_TYPES, type MessageType, type Settings, type Workspace } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  importWorkspace,
  loadExampleData,
  removeExampleData,
  resetWorkspace,
  updateSettings,
} from "@/lib/workspace-actions";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";

function summary(ws: Workspace): string {
  const n = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  return [
    n(ws.prospects.length, "prospect"),
    n(ws.samples.length, "writing sample"),
    n(ws.drafts.length, "draft"),
    ws.profile ? "a writing profile" : "no writing profile",
  ].join(", ");
}

export function SettingsView() {
  const hydrated = useHydrated();
  const workspace = useWorkspace();
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Bumped when the whole workspace is replaced, so the details form reloads its values.
  const [revision, setRevision] = useState(0);
  const onReplaced = () => {
    setRevision((r) => r + 1);
    setSavedAt(null);
  };
  if (!hydrated) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-64" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <DetailsForm
        key={revision}
        settings={workspace.settings}
        savedAt={savedAt}
        onSaved={setSavedAt}
      />
      <DemoSection workspace={workspace} />
      <BackupSection workspace={workspace} onReplaced={onReplaced} />
      <ResetSection workspace={workspace} onReplaced={onReplaced} />
    </div>
  );
}

// --- Your details & preferences ---------------------------------------------

type DetailsValues = Pick<
  Settings,
  "senderName" | "senderRole" | "companyName" | "valueProposition" | "defaultMessageType"
>;

function DetailsForm({
  settings,
  savedAt,
  onSaved,
}: {
  settings: Settings;
  savedAt: number | null;
  onSaved: (at: number | null) => void;
}) {
  const [values, setValues] = useState<DetailsValues>({
    senderName: settings.senderName,
    senderRole: settings.senderRole,
    companyName: settings.companyName,
    valueProposition: settings.valueProposition,
    defaultMessageType: settings.defaultMessageType,
  });
  const dirty = (Object.keys(values) as (keyof DetailsValues)[]).some(
    (k) => values[k].trim() !== settings[k],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!dirty) return;
    updateSettings({
      senderName: values.senderName.trim(),
      senderRole: values.senderRole.trim(),
      companyName: values.companyName.trim(),
      valueProposition: values.valueProposition.trim(),
      defaultMessageType: values.defaultMessageType,
    });
    onSaved(Date.now());
  };

  const set = <K extends keyof DetailsValues>(key: K, value: DetailsValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    onSaved(null);
  };

  return (
    <Card>
      <CardHeader title="Your details and preferences" />
      <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-3">
        {(
          [
            ["senderName", "Your name"],
            ["senderRole", "Your role"],
            ["companyName", "Your company"],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} id={`settings-${key}`} label={label}>
            {(p) => (
              <Input
                {...p}
                maxLength={AI_LIMITS.senderField}
                value={values[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            )}
          </Field>
        ))}
        <div className="sm:col-span-3">
          <Field
            id="settings-valueProposition"
            label="What you offer"
            hint="Plain facts about what you sell and for whom. Drafts only claim what's written here."
            counter={{ value: values.valueProposition.length, max: AI_LIMITS.offer }}
          >
            {(p) => (
              <Textarea
                {...p}
                rows={3}
                maxLength={AI_LIMITS.offer}
                value={values.valueProposition}
                onChange={(e) => set("valueProposition", e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field id="settings-defaultMessageType" label="Default message type">
          {(p) => (
            <Select
              {...p}
              className="w-full"
              value={values.defaultMessageType}
              onChange={(e) => set("defaultMessageType", e.target.value as MessageType)}
            >
              {MESSAGE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {MESSAGE_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="flex items-end justify-end gap-3 sm:col-span-2">
          <p className="text-[12px] text-fg-subtle" aria-live="polite">
            {savedAt && !dirty ? "Saved" : ""}
          </p>
          {/* Not disabled after saving: disabling the focused button would drop keyboard focus. */}
          <Button type="submit" variant="primary">
            Save details
          </Button>
        </div>
      </form>
    </Card>
  );
}

// --- Demo mode ----------------------------------------------------------------

function DemoSection({ workspace }: { workspace: Workspace }) {
  const aiStatus = useAiStatus();
  const demo = workspace.settings.demoMode;
  const exampleCount =
    workspace.prospects.filter((p) => p.id.startsWith(DEMO_PREFIX)).length +
    workspace.samples.filter((s) => s.id.startsWith(DEMO_PREFIX)).length;
  const [confirmRemove, setConfirmRemove] = useState(false);

  const liveText =
    aiStatus.state === "loading"
      ? "Checking…"
      : aiStatus.state === "error"
        ? "Couldn't check"
        : aiStatus.status.live
          ? `Available (${aiStatus.status.model})`
          : "Not configured on this server";

  return (
    <Card id="demo" className="scroll-mt-6">
      <CardHeader title="Demo mode" />
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="text-[13px] leading-relaxed text-fg-muted">
            <p id="demo-mode-label" className="font-medium text-fg">
              Generate without an API key
            </p>
            <p className="mt-0.5 max-w-xl" id="demo-mode-description">
              Writing profiles come from a simple statistical analysis of your samples, and drafts are
              assembled from templates using your notes. Everything runs on this device and nothing is
              sent to an AI provider. The output is less natural than live AI.
            </p>
            <p className="mt-2 text-[12px] text-fg-subtle">Live generation: {liveText}</p>
          </div>
          <Switch
            checked={demo}
            onChange={(checked) => updateSettings({ demoMode: checked })}
            labelledBy="demo-mode-label"
            describedBy="demo-mode-description"
          />
        </div>
        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-[13px]">
            <p className="font-medium text-fg">Example data</p>
            <p className="text-fg-muted">
              {exampleCount
                ? `${exampleCount} example records are in your workspace.`
                : "Three fictional prospects and three writing samples to explore with."}
            </p>
          </div>
          <div className="flex gap-2">
            {exampleCount > 0 && (
              <Button onClick={() => setConfirmRemove(true)}>Remove example data</Button>
            )}
            <Button onClick={loadExampleData} disabled={exampleCount >= 6}>
              Load example data
            </Button>
          </div>
        </div>
      </div>
      {confirmRemove && (
        <ConfirmDialog
          title="Remove example data?"
          confirmLabel="Remove"
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            removeExampleData();
            setConfirmRemove(false);
          }}
        >
          The example prospects and samples will be removed, including any edits you made to them.
          Drafts you wrote for example prospects are kept in the Library. Your own records are not
          affected.
        </ConfirmDialog>
      )}
    </Card>
  );
}

function Switch({
  checked,
  onChange,
  labelledBy,
  describedBy,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelledBy: string;
  describedBy: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors",
        checked ? "bg-accent" : "bg-border-strong",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform",
          checked && "translate-x-4",
        )}
      />
    </button>
  );
}

// --- Backup and export ----------------------------------------------------------

function BackupSection({ workspace, onReplaced }: { workspace: Workspace; onReplaced: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ workspace: Workspace; name: string; exportedAt: string | null } | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ""; // allow re-selecting the same file
    if (!file) return;
    setMessage(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setMessage({ kind: "error", text: "That file is larger than 5 MB, so it can't be an Outwrite backup." });
      return;
    }
    const result = parseBackup(await file.text());
    if (!result.ok) {
      setMessage({ kind: "error", text: result.error });
      return;
    }
    setPending({ workspace: result.workspace, name: file.name, exportedAt: result.exportedAt });
  };

  return (
    <Card>
      <CardHeader title="Backup and export" />
      <div className="divide-y divide-border">
        <Row
          icon={FileJson}
          title="Export a JSON backup"
          detail={`Everything in this workspace: ${summary(workspace)}.`}
        >
          <Button
            onClick={() =>
              downloadFile(`outwrite-backup-${dateStamp()}.json`, serializeBackup(workspace), "application/json")
            }
          >
            <Download aria-hidden /> Export
          </Button>
        </Row>
        <Row
          icon={Upload}
          title="Import a JSON backup"
          detail="Replaces the current workspace after you confirm. The file is read in this browser and not uploaded."
        >
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            id="import-file"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button onClick={() => fileRef.current?.click()}>
            <Upload aria-hidden /> Choose file…
          </Button>
        </Row>
        <Row
          icon={FileSpreadsheet}
          title="Export prospects as CSV"
          detail={
            workspace.prospects.length
              ? `${workspace.prospects.length} prospects, for spreadsheets or your CRM.`
              : "Add prospects to export them."
          }
        >
          <Button
            disabled={workspace.prospects.length === 0}
            onClick={() =>
              downloadFile(
                `outwrite-prospects-${dateStamp()}.csv`,
                prospectsToCsv(workspace.prospects),
                "text/csv;charset=utf-8",
              )
            }
          >
            <Download aria-hidden /> Export CSV
          </Button>
        </Row>
        {message && (
          <p
            role={message.kind === "error" ? "alert" : "status"}
            className={cn(
              "flex items-center gap-2 px-4 py-3 text-[13px]",
              message.kind === "error" ? "text-danger" : "text-fg-muted",
            )}
          >
            {message.kind === "success" && <Check className="size-4 text-accent" aria-hidden />}
            {message.text}
          </p>
        )}
      </div>

      {pending && (
        <ConfirmDialog
          title="Replace your workspace?"
          confirmLabel="Replace workspace"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            importWorkspace(pending.workspace);
            onReplaced();
            setPending(null);
            setMessage({ kind: "success", text: `Imported ${pending.name}.` });
          }}
        >
          {`“${pending.name}”${pending.exportedAt ? `, exported ${new Date(pending.exportedAt).toLocaleDateString()},` : ""} contains ${summary(pending.workspace)}. It will replace everything currently here (${summary(workspace)}). This can't be undone, so export a backup first if you might need the current data.`}
        </ConfirmDialog>
      )}
    </Card>
  );
}

function Row({
  icon: Icon,
  title,
  detail,
  children,
}: {
  icon: typeof FileJson;
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
        <div className="text-[13px]">
          <p className="font-medium text-fg">{title}</p>
          <p className="text-fg-muted">{detail}</p>
        </div>
      </div>
      <div className="shrink-0 sm:ml-4">{children}</div>
    </div>
  );
}

// --- Reset ----------------------------------------------------------------------

function ResetSection({ workspace, onReplaced }: { workspace: Workspace; onReplaced: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <Card className="border-danger/30">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3 text-[13px]">
          <RotateCcw className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <div>
            <p className="font-medium text-fg">Reset workspace</p>
            <p className="text-fg-muted" role={done ? "status" : undefined}>
              {done
                ? "Workspace reset. All data has been removed from this browser."
                : "Permanently delete all prospects, samples, your profile, drafts and details from this browser."}
            </p>
          </div>
        </div>
        <Button variant="danger" onClick={() => setConfirming(true)}>
          Reset workspace
        </Button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Delete everything in this workspace?"
          confirmLabel="Delete everything"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            resetWorkspace();
            onReplaced();
            setConfirming(false);
            setDone(true);
          }}
        >
          {`This permanently removes ${summary(workspace)}, plus your saved details. It can't be undone. Export a JSON backup first if you might need any of it.`}
        </ConfirmDialog>
      )}
    </Card>
  );
}
