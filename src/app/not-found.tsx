import { Compass } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <>
      <h1 className="sr-only">Page not found</h1>
      <Card className="mx-auto mt-8 max-w-md">
        <EmptyState
          icon={Compass}
          title="Page not found"
          action={
            <ButtonLink href="/" variant="primary">
              Go to Overview
            </ButtonLink>
          }
        >
          There&rsquo;s nothing at this address.
        </EmptyState>
      </Card>
    </>
  );
}
