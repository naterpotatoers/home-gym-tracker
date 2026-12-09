import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A stand-in database: every query resolves with no rows and a count of 0 —
 * except a DELETE, which returns the rows it "removed" (`deleted`). That is
 * what PostgREST does for `.delete().eq("id", x).select("id")`: an empty list
 * when no row had that id, with no error.
 */
let deleted: { id: string }[] = [];
const deletes: string[] = [];

function query(table: string) {
  let isDelete = false;
  const builder: Record<string, unknown> = {
    then(resolve: (value: unknown) => void) {
      resolve({ data: isDelete ? deleted : [], count: 0, error: null });
    },
  };
  for (const method of ["select", "eq", "neq", "in", "limit", "order", "like", "gte", "lte"]) {
    builder[method] = () => builder;
  }
  builder.delete = () => {
    isDelete = true;
    deletes.push(table);
    return builder;
  };
  return builder;
}

vi.mock("server-only", () => ({}));
vi.mock("../db/client", () => ({ supabase: { from: query } }));

const { deleteRoutine } = await import("./routines");
const { deleteProgram, deleteAssignment } = await import("./programs");
const { deleteExercise } = await import("./exercises");

const cases = [
  { name: "deleteRoutine", run: deleteRoutine, table: "routines" },
  { name: "deleteProgram", run: deleteProgram, table: "programs" },
  { name: "deleteAssignment", run: deleteAssignment, table: "assignments" },
  { name: "deleteExercise", run: deleteExercise, table: "exercises" },
] as const;

beforeEach(() => {
  deleted = [];
  deletes.length = 0;
});

// These used to report success for an id that wasn't there — the API answered
// 200 to a DELETE that removed nothing. "not found" is what apiWrite maps to 404.
describe("a delete says so when the id isn't there", () => {
  for (const { name, run, table } of cases) {
    it(`${name}: no such row → "not found"`, async () => {
      await expect(run("nope")).rejects.toThrow(/not found/);
      expect(deletes).toEqual([table]);
    });

    it(`${name}: a real row → its id`, async () => {
      deleted = [{ id: "x_1" }];
      await expect(run("x_1")).resolves.toBe("x_1");
    });
  }
});
