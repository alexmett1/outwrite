import { cn } from "@/lib/utils";

/** Neutral placeholder shown while browser data loads (avoids flashing empty states). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-md bg-surface-muted", className)} />;
}
