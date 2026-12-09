import { unstable_rethrow } from "next/navigation";
import type { FormResult } from "./form-result";
import { errorMessage } from "./format";

/**
 * How a server action's failure reaches the browser.
 *
 * In a production build a message THROWN by a server action never arrives:
 * React sends only a digest and the browser builds one fixed sentence ("An
 * error occurred in the Server Components render…"). `next dev` passes the
 * message through, so the difference only shows once deployed. So an action
 * never relies on a throw to tell the user something — it returns the
 * message as a value:
 *
 *  - an action called from an event handler wraps its body in `safely()` and
 *    the caller reads it through `unwrap()` (or `runAction`, which does);
 *  - an action a form submits wraps its body in `formSafely()` and returns a
 *    FormResult, which `useFormAction` shows beside the button.
 *
 * Ops (src/lib/ops) and everything below them keep throwing; this is only
 * the last step before the wire. Not a "use server" file — these are helpers,
 * not endpoints.
 */
export type ActionFailure = { actionError: string };

/** What a `safely()` action resolves to. */
export type ActionResult<T = void> = T | ActionFailure;

export function isActionFailure(value: unknown): value is ActionFailure {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { actionError?: unknown }).actionError === "string"
  );
}

const FALLBACK = "Something went wrong — try again.";

/** Server side: run an action's body; anything it throws comes back as an
 *  ActionFailure. Next's own control-flow throws (redirect, notFound) pass
 *  through untouched. */
export async function safely<T>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return await body();
  } catch (e) {
    unstable_rethrow(e);
    return { actionError: errorMessage(e, FALLBACK) };
  }
}

/** Server side, for an action a form submits: the same, as a FormResult. */
export async function formSafely(body: () => Promise<FormResult>): Promise<FormResult> {
  try {
    return await body();
  } catch (e) {
    unstable_rethrow(e);
    return { error: errorMessage(e, FALLBACK) };
  }
}

/** Client side: the action's value — or its failure thrown as an Error that
 *  carries the real message (an Error made in the browser keeps its text). */
export async function unwrap<T>(result: PromiseLike<ActionResult<T>>): Promise<T> {
  const value = await result;
  if (isActionFailure(value)) throw new Error(value.actionError);
  return value;
}
