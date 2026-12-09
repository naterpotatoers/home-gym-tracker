"use client";

/**
 * What an error screen can honestly say about the error it was handed.
 *
 * In a production build an error that started on the server arrives with its
 * message replaced by a fixed sentence and a `digest` — the real text is only
 * in the server log. So that sentence is never shown as if it explained
 * anything: the screen names the usual cause and gives the digest to look up.
 * (`next dev` sends the real message, and an error thrown in the browser
 * always has one — those are shown as they are.)
 */
export function ErrorDetail({ error }: { error: Error & { digest?: string } }) {
  const hidden = !error.message || /omitted in production/i.test(error.message);
  if (!hidden) {
    return <p className="mt-3 text-sm text-muted">{error.message}</p>;
  }
  return (
    <>
      <p className="mt-3 text-sm text-muted">
        The page couldn&apos;t load. Most often the database didn&apos;t answer in time — wait a moment
        and retry.
      </p>
      {error.digest && (
        <p className="mt-1 text-xs text-muted">
          The full message is in the server log, under error{" "}
          <span className="font-mono">{error.digest}</span>.
        </p>
      )}
    </>
  );
}
