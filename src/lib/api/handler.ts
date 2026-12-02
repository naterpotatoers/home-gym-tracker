import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateAll } from "../actions/_helpers";
import { errorMessage } from "../format";

/**
 * The /api/v1 front door. Every route handler goes through apiRead or
 * apiWrite, which check the bearer token first — there is no proxy-level
 * auth (Next's docs: don't rely on proxy alone). Writes run the same ops as
 * the server actions (src/lib/ops/) and then revalidate, like the actions.
 */

/** Constant-time token check. Hashing first makes the lengths equal, so a
 *  wrong-length token takes the same path as a wrong one. No configured
 *  token → never authorized. */
export function tokenMatches(header: string | null, expected: string | undefined): boolean {
  if (!expected || !header?.startsWith("Bearer ")) return false;
  const given = createHash("sha256").update(header.slice("Bearer ".length).trim()).digest();
  const want = createHash("sha256").update(expected).digest();
  return timingSafeEqual(given, want);
}

/** Thrown-error → HTTP status. The ops throw readable messages:
 *  - 503 when Supabase didn't answer (timeoutFetch's deadline, a dead
 *    connection) — the request itself may be fine, so the caller can retry;
 *  - 404 for a missing id, including `.single()` on zero rows (PostgREST's
 *    "Cannot coerce the result to a single JSON object");
 *  - 400 for everything else the caller can fix. */
export function errorStatus(message: string): number {
  if (/didn't answer within|fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT/i.test(message)) return 503;
  if (/not found|doesn't exist|no longer exists|Cannot coerce the result to a single JSON object/i.test(message)) {
    return 404;
  }
  return 400;
}

function authFailure(request: Request): Response | null {
  const expected = process.env.GYM_API_TOKEN;
  if (!expected) {
    return Response.json({ error: "API disabled: set GYM_API_TOKEN on the server." }, { status: 503 });
  }
  if (!tokenMatches(request.headers.get("authorization"), expected)) {
    return Response.json({ error: "Missing or wrong bearer token." }, { status: 401 });
  }
  return null;
}

async function guarded(request: Request, body: () => Promise<Response>): Promise<Response> {
  const denied = authFailure(request);
  if (denied) return denied;
  try {
    return await body();
  } catch (error) {
    if (!(error instanceof Error)) {
      return Response.json({ error: errorMessage(error, "unexpected error") }, { status: 500 });
    }
    return Response.json({ error: error.message }, { status: errorStatus(error.message) });
  }
}

/** The request body as JSON; an empty body reads as null. */
export async function jsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Body must be valid JSON.");
  }
}

type Ctx<P> = { params: Promise<P> };

/** GET: the view, or 404 when it's null. */
export function apiRead<P = Record<string, never>>(
  fn: (params: P, request: Request) => Promise<unknown>,
) {
  return (request: Request, ctx: Ctx<P>) =>
    guarded(request, async () => {
      const value = await fn(await ctx.params, request);
      if (value === null || value === undefined) {
        return Response.json({ error: "Not found." }, { status: 404 });
      }
      return Response.json(value);
    });
}

/** POST/PUT/PATCH/DELETE: run the op, revalidate every page (exactly what
 *  the server actions do), answer `{ ok: true, id }`. */
export function apiWrite<P = Record<string, never>>(
  fn: (params: P, request: Request) => Promise<string | void>,
  { status = 200 }: { status?: number } = {},
) {
  return (request: Request, ctx: Ctx<P>) =>
    guarded(request, async () => {
      const id = await fn(await ctx.params, request);
      revalidateAll();
      return Response.json({ ok: true, ...(id ? { id } : {}) }, { status });
    });
}
