import type { Metadata } from "next";
import { OverviewDashboard } from "@/components/overview/overview-dashboard";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="Your prospects, drafts and writing profile at a glance. Everything here is calculated from data stored in this browser."
      />
      <OverviewDashboard />
    </>
  );
}
