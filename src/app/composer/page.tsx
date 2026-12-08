import type { Metadata } from "next";
import { Suspense } from "react";
import { ComposerSkeleton, ComposerView } from "@/components/composer/composer-view";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Composer" };

export default function ComposerPage() {
  return (
    <>
      <PageHeader
        title="Composer"
        description="Draft outreach from your own prospect notes, in your own writing style."
      />
      {/* useSearchParams (?prospect=id) needs a Suspense boundary for static prerendering. */}
      <Suspense fallback={<ComposerSkeleton />}>
        <ComposerView />
      </Suspense>
    </>
  );
}
