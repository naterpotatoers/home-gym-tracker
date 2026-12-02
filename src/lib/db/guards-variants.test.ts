import { beforeEach, describe, expect, it, vi } from "vitest";

/** assertVariants against a fake PostgREST: the live table, and the seed
 *  fallback while the table doesn't exist. */
let response: { data: unknown; error: { code?: string; message: string } | null };
vi.mock("server-only", () => ({}));
vi.mock("./client", () => ({
  supabase: { from: () => ({ select: () => ({ in: async () => response }) }) },
}));
const { assertVariants } = await import("./guards");

describe("assertVariants", () => {
  beforeEach(() => {
    response = {
      data: [
        { exercise_id: "squat", modality_id: "barbell" },
        { exercise_id: "prone_leg_curl", modality_id: "machine" },
      ],
      error: null,
    };
  });

  it("passes real pairs and names the first forged one", async () => {
    await expect(assertVariants([{ exerciseId: "squat", modalityId: "barbell" }])).resolves.toBeUndefined();
    await expect(
      assertVariants([
        { exerciseId: "prone_leg_curl", modalityId: "machine" },
        { exerciseId: "squat", modalityId: "ankle_weight" },
      ]),
    ).rejects.toThrow("squat has no ankle_weight variant.");
  });

  it("no pairs → no query", async () => {
    response = { data: null, error: { message: "should not be called" } };
    await expect(assertVariants([])).resolves.toBeUndefined();
  });

  it("falls back to the seed catalog on an un-migrated DB", async () => {
    response = { data: null, error: { code: "PGRST205", message: "missing" } };
    await expect(assertVariants([{ exerciseId: "squat", modalityId: "barbell" }])).resolves.toBeUndefined();
    await expect(assertVariants([{ exerciseId: "squat", modalityId: "ankle_weight" }])).rejects.toThrow(/no ankle_weight/);
  });

  it("surfaces other DB errors", async () => {
    response = { data: null, error: { code: "XX000", message: "boom" } };
    await expect(assertVariants([{ exerciseId: "squat", modalityId: "barbell" }])).rejects.toThrow("checking variants: boom");
  });
});
