import type { ReactNode } from "react";
import { MobileNav } from "./mobile-nav";
import { LocalStorageNote, NavList, Wordmark } from "./nav-list";
import { StorageNotice } from "./storage-notice";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-6 border-r border-border bg-bg px-3 py-4 md:flex">
        <Wordmark />
        <nav aria-label="Main">
          <NavList />
        </nav>
        <div className="mt-auto">
          <LocalStorageNote />
        </div>
      </aside>

      <MobileNav />

      <main id="main" tabIndex={-1} className="md:pl-60 focus:outline-none">
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 md:py-10">
          <StorageNotice />
          {children}
        </div>
      </main>
    </>
  );
}
