import { Database, Send } from "lucide-react";
import type { Metadata } from "next";
import { Card, CardHeader } from "@/components/ui/card";
import { SettingsView } from "@/components/settings/settings-view";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Workspace preferences, backups and how your data is handled."
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Data and privacy" />
          <div className="grid gap-5 p-4 sm:grid-cols-2">
            <PrivacyPoint icon={Database} title="Stored in this browser">
              Prospects, writing samples, your writing profile, drafts and settings are saved in
              this browser&rsquo;s localStorage. There is no account and no Outwrite database.
              Clearing site data, switching browsers or using a private window means the data is
              not available, so keep a backup. An unsaved draft in the Composer is kept in this
              tab&rsquo;s sessionStorage until you close the tab.
            </PrivacyPoint>
            <PrivacyPoint icon={Send} title="Sent to the AI provider when generating">
              Live generation sends what each request needs through Outwrite&rsquo;s server to
              OpenAI: your writing samples for profile analysis; for drafts, the selected
              prospect&rsquo;s details, your samples and approved profile, your details and offer,
              and the objective. The server doesn&rsquo;t store or log it. Demo mode sends
              nothing.
            </PrivacyPoint>
          </div>
        </Card>

        <SettingsView />
      </div>
    </>
  );
}

function PrivacyPoint({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Database;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
      <div>
        <h3 className="text-[13px] font-medium text-fg">{title}</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{children}</p>
      </div>
    </div>
  );
}
