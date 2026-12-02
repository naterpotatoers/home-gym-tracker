import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../actions/_helpers", () => ({ revalidateAll: () => {} }));
const { errorStatus, tokenMatches } = await import("./handler");

describe("tokenMatches", () => {
  it("accepts only the exact bearer token", () => {
    expect(tokenMatches("Bearer s3cret", "s3cret")).toBe(true);
    expect(tokenMatches("Bearer s3cre", "s3cret")).toBe(false);
    expect(tokenMatches("Bearer s3cret-and-more", "s3cret")).toBe(false);
    expect(tokenMatches("s3cret", "s3cret")).toBe(false);
    expect(tokenMatches(null, "s3cret")).toBe(false);
  });

  it("never authorizes when no token is configured", () => {
    expect(tokenMatches("Bearer ", undefined)).toBe(false);
    expect(tokenMatches("Bearer ", "")).toBe(false);
  });
});

describe("errorStatus", () => {
  it("maps not-found messages to 404, everything else to 400", () => {
    expect(errorStatus("Routine r_x not found.")).toBe(404);
    expect(errorStatus("Row 12 doesn't exist — this routine has 9 rows.")).toBe(404);
    expect(errorStatus("That routine no longer exists.")).toBe(404);
    expect(errorStatus("duplicating program: Cannot coerce the result to a single JSON object")).toBe(404);
    expect(errorStatus("Reps must be 0–100.")).toBe(400);
  });

  it("maps Supabase timeouts and dead connections to 503 (retryable)", () => {
    expect(errorStatus("reading routine: Supabase didn't answer within 10s — try again.")).toBe(503);
    expect(errorStatus("reading routine: TypeError: fetch failed")).toBe(503);
  });
});
