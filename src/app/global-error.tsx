"use client";
import { ErrorDetail } from "@/components/error-detail";
import { Button } from "@/components/ui";
// This screen replaces the root layout, so it brings the styles itself.
import "./globals.css";

/** The last resort: the root layout itself failed, so `error.tsx` (which
 *  lives inside it) never got the chance. Its own document, no nav. */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full font-sans">
        <title>Something broke · Nates Gym</title>
        <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
          <h1 className="text-2xl font-bold tracking-tight">Something broke</h1>
          <ErrorDetail error={error} />
          <Button onClick={() => unstable_retry()} className="mt-5">
            Retry
          </Button>
        </main>
      </body>
    </html>
  );
}
