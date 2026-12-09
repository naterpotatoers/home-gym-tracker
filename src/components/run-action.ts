"use client";

import { unstable_rethrow } from "next/navigation";
import { unwrap } from "@/lib/action-result";
import { errorMessage } from "@/lib/format";

/**
 * Await a server action from an event handler. Next's redirect/notFound
 * signals pass through (many actions redirect on success — reporting that
 * throw would show a successful delete as "Delete failed."); any other
 * failure goes to `onError` as a message. Resolves true on a plain success.
 *
 * `action` must RETURN the server action's result (`() => deleteX(id)`, or
 * `return`/`unwrap` it in a longer body): the failure is a returned value
 * (action-result.ts), so one that is awaited and dropped is lost.
 */
export async function runAction(
  action: () => Promise<unknown>,
  onError: (message: string) => void,
  fallback: string,
): Promise<boolean> {
  try {
    await unwrap(action());
    return true;
  } catch (e) {
    unstable_rethrow(e);
    onError(errorMessage(e, fallback));
    return false;
  }
}
