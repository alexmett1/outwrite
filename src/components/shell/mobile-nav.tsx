"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LocalStorageNote, NavList, Wordmark } from "./nav-list";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel?.querySelector<HTMLElement>("a, button")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      // Keep keyboard focus inside the drawer while it is open.
      if (event.key === "Tab" && panel) {
        const focusable = panel.querySelectorAll<HTMLElement>("a, button");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <div className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-bg/95 px-3 backdrop-blur">
        <Wordmark />
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="mobile-nav-panel"
          className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
        >
          <Menu className="size-4" aria-hidden />
          <span className="sr-only">Open navigation</span>
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-fg/20" onClick={close} aria-hidden />
          <div
            ref={panelRef}
            id="mobile-nav-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-64 max-w-[85vw] flex-col gap-6 border-r border-border bg-bg p-3"
          >
            <div className="flex h-8 items-center justify-between">
              <Wordmark />
              <button
                type="button"
                onClick={close}
                className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
              >
                <X className="size-4" aria-hidden />
                <span className="sr-only">Close navigation</span>
              </button>
            </div>
            <nav aria-label="Main">
              <NavList onNavigate={() => setOpen(false)} />
            </nav>
            <div className="mt-auto">
              <LocalStorageNote />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
