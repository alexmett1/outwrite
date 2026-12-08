"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Route-level error boundary: the sidebar stays usable and data in localStorage is untouched. */
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card className="mx-auto mt-8 max-w-md">
      <div className="flex flex-col items-center px-6 py-10 text-center">
        <TriangleAlert className="mb-3 size-5 text-danger" aria-hidden />
        <h1 className="text-sm font-medium text-fg">This page ran into a problem</h1>
        <p className="mt-1 text-[13px] text-fg-muted">
          Your workspace data is still saved in this browser. Try again, or export a backup from
          Settings if the problem continues.
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="primary" onClick={() => retry()}>
            Try again
          </Button>
          <ButtonLink href="/settings">Go to Settings</ButtonLink>
        </div>
      </div>
    </Card>
  );
}
