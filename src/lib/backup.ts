// JSON backup / restore and CSV export. Pure functions plus a download helper.

import { PROSPECT_STATUS_LABELS } from "./labels";
import type { Prospect, Workspace } from "./types";
import { parseWorkspace } from "./workspace-schema";

const BACKUP_APP = "outwrite";
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export function serializeBackup(workspace: Workspace): string {
  return JSON.stringify(
    { app: BACKUP_APP, exportedAt: new Date().toISOString(), workspace },
    null,
    2,
  );
}

export type ParsedBackup =
  | { ok: true; workspace: Workspace; exportedAt: string | null }
  | { ok: false; error: string };

/** Accepts an Outwrite backup file, or a bare workspace object. */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file isn't valid JSON." };
  }
  const wrapped =
    typeof data === "object" && data !== null && "workspace" in data
      ? (data as { app?: unknown; exportedAt?: unknown; workspace: unknown })
      : null;
  if (wrapped && wrapped.app !== undefined && wrapped.app !== BACKUP_APP) {
    return { ok: false, error: "This file isn't an Outwrite backup." };
  }
  const workspace = parseWorkspace(wrapped ? wrapped.workspace : data);
  if (!workspace) {
    return {
      ok: false,
      error: "This file isn't a supported Outwrite backup (unknown format or version).",
    };
  }
  return {
    ok: true,
    workspace,
    exportedAt: wrapped && typeof wrapped.exportedAt === "string" ? wrapped.exportedAt : null,
  };
}

/**
 * Escapes one CSV cell. Cells that a spreadsheet would treat as a formula
 * (starting with = + - @ or a control character) are prefixed with an
 * apostrophe to prevent CSV injection.
 */
export function csvCell(value: string): string {
  let v = value;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function prospectsToCsv(prospects: Prospect[]): string {
  const header = [
    "Name",
    "Title",
    "Company",
    "Website",
    "Status",
    "Research notes",
    "Pain points",
    "Created",
    "Updated",
  ];
  const rows = prospects.map((p) => [
    p.name,
    p.title,
    p.company,
    p.website,
    PROSPECT_STATUS_LABELS[p.status],
    p.researchNotes,
    p.painPoints,
    p.createdAt,
    p.updatedAt,
  ]);
  // CRLF line endings and a BOM so Excel opens UTF-8 correctly.
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function dateStamp(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}
