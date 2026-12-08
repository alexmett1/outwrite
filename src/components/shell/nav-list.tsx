"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useHydrated, useWorkspace } from "@/lib/workspace-store";

export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-0.5">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors",
                active
                  ? "bg-surface-muted font-medium text-fg"
                  : "text-fg-muted hover:bg-surface-muted hover:text-fg",
              )}
            >
              <Icon
                className={cn("size-4", active ? "text-accent" : "text-fg-subtle")}
                aria-hidden
              />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2 px-2.5 text-[15px] font-semibold tracking-tight text-fg">
      <span
        aria-hidden
        className="flex size-5 items-center justify-center rounded-[5px] bg-accent text-[11px] font-bold text-accent-fg"
      >
        O
      </span>
      Outwrite
    </Link>
  );
}

export function LocalStorageNote() {
  const hydrated = useHydrated();
  const { settings } = useWorkspace();
  return (
    <div className="flex flex-col gap-2 px-2.5">
      {hydrated && settings.demoMode && (
        <Link
          href="/settings#demo"
          className="self-start rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-fg-muted hover:text-fg"
        >
          Demo mode on
        </Link>
      )}
      <p className="text-[12px] leading-relaxed text-fg-subtle">
        Your workspace is stored locally in this browser.
      </p>
    </div>
  );
}
