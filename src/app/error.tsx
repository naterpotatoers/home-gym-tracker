"use client";
import { ErrorDetail } from "@/components/error-detail";
import { Button, PageShell } from "@/components/ui";

/** A page failed to render (its data didn't load, or a component threw). The
 *  nav stays: this sits inside the root layout. Failures of a tap — a save,
 *  a delete — never come here; actions return those to the control that was
 *  tapped (src/lib/action-result.ts). */
export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <PageShell>
      <h1 className="text-2xl font-bold tracking-tight">Something broke</h1>
      <ErrorDetail error={error} />
      <Button onClick={() => unstable_retry()} className="mt-5">
        Retry
      </Button>
    </PageShell>
  );
}
