"use client";

import { TriangleAlert } from "lucide-react";
import { useWorkspaceState } from "@/lib/workspace-store";

/** Surfaces storage problems instead of failing silently. */
export function StorageNotice() {
  const { loadStatus, saveError } = useWorkspaceState();

  let message: string | null = saveError;
  if (!message && loadStatus === "recovered") {
    message =
      "Saved workspace data could not be read, so an empty workspace was started. The unreadable data was kept in browser storage under “outwrite:workspace:corrupt”.";
  }
  if (!message) return null;

  return (
    <div
      role="alert"
      className="mb-6 flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger-subtle px-3 py-2.5 text-[13px] text-danger"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>{message}</p>
    </div>
  );
}
