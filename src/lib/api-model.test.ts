import { describe, expect, it } from "vitest";
import {
  exerciseDetail,
  insertRow,
  newRow,
  patchRow,
  programDetail,
  routineDetail,
  rowIndex,
  type RowVariant,
} from "./api-model";
import { seedSnapshot } from "./data/seed-snapshot";
import {
  parseExercisePayloadBody,
  parseRoutineBody,
  parseRoutineRow,
  parseRowPatch,
} from "./api-bodies";
import { exercisePayloadProblem, normalizeExercisePayload } from "./validate";

const data = seedSnapshot();

function variantOf(exerciseId: string, modalityId: string): RowVariant {
  const em = data.modalitiesByExercise.get(exerciseId)!.find((m) => m.modalityId === modalityId)!;
  const e = data.exerciseById.get(exerciseId)!;
  return { exerciseModality: em, pattern: e.pattern, metricType: e.metricType };
}

describe("read views", () => {
  it("routineDetail: rows in order, with names; null for an unknown id", () => {
    const routine = data.routines.find((r) => (data.exercisesByRoutine.get(r.id)?.length ?? 0) > 2)!;
    const detail = routineDetail(data, routine.id)!;
    expect(detail.rows.map((r) => r.order)).toEqual(detail.rows.map((_, i) => i + 1));
    expect(detail.rows[0].exerciseName).toBe(data.exerciseById.get(detail.rows[0].exerciseId)!.name);
    expect(routineDetail(data, "r_nope")).toBeNull();
  });

  it("a GET routine body PUTs back unchanged (exerciseName and all)", () => {
    const routine = data.routines.find((r) => (data.exercisesByRoutine.get(r.id)?.length ?? 0) > 0)!;
    const detail = JSON.parse(JSON.stringify(routineDetail(data, routine.id)));
    const body = parseRoutineBody(detail, routine.id, "replace");
    expect(body.rows).toEqual(data.exercisesByRoutine.get(routine.id));
  });

  it("a GET conditioning row round-trips", () => {
    const bike = data.routineExercises.find((r) => r.conditioning !== null);
    if (!bike) return;
    expect(parseRoutineRow(JSON.parse(JSON.stringify(bike)), bike.routineId, bike.order - 1)).toEqual(bike);
  });

  it("programDetail: one entry per week, days sorted", () => {
    const program = data.programs.find((p) => data.programDays.some((d) => d.programId === p.id))!;
    const detail = programDetail(data, program.id)!;
    expect(detail.schedule).toHaveLength(program.weeks);
    for (const week of detail.schedule) {
      const days = week.days.map((d) => d.dayOfWeek);
      expect(days).toEqual([...days].sort((a, b) => a - b));
    }
    expect(programDetail(data, "p_nope")).toBeNull();
  });

  it("exerciseDetail is a valid ExercisePayload that PUT accepts as is", () => {
    const detail = exerciseDetail(data, "nordic_curl")!;
    const parsed = parseExercisePayloadBody(JSON.parse(JSON.stringify(detail)));
    expect(parsed.modalities.map((m) => m.modalityId)).toEqual(detail.modalities.map((m) => m.modalityId));
    expect(parsed.scores).toEqual(detail.scores);
    // Hand-tuned seed scores aren't role values, so only check the shape rules
    // that don't depend on roles.
    const problem = exercisePayloadProblem(normalizeExercisePayload(parsed));
    expect(problem === null || /use a role/.test(problem)).toBe(true);
  });
});

describe("row edits", () => {
  const row = data.exercisesByRoutine.get(data.routines[0].id)![0];

  it("a plain edit changes only the given fields", () => {
    const next = patchRow(row, { notes: "new", repMin: 10 }, null);
    expect(next).toEqual({ ...row, notes: "new", repMin: 10 });
  });

  it("a swap takes the new variant's mode and band role, keeps the prescription", () => {
    const base = { ...row, unilateralMode: "single_side" as const, sets: 3, notes: "keep" };
    const next = patchRow(base, { exerciseId: "prone_leg_curl", modalityId: "machine" }, variantOf("prone_leg_curl", "machine"));
    expect(next).toMatchObject({
      exerciseId: "prone_leg_curl",
      modalityId: "machine",
      unilateralMode: "bilateral",
      bandRole: null,
      sets: 3,
      notes: "keep",
    });
  });

  it("a swap honours an explicit mode, and needs the variant", () => {
    const next = patchRow(
      row,
      { exerciseId: "prone_leg_curl", modalityId: "machine", unilateralMode: "alternating" },
      variantOf("prone_leg_curl", "machine"),
    );
    expect(next.unilateralMode).toBe("alternating");
    expect(() => patchRow(row, { exerciseId: "prone_leg_curl", modalityId: "barbell" }, null)).toThrow(/no barbell variant/);
  });

  it("a conditioning patch changes only the fields it names", () => {
    const bike = {
      ...row,
      conditioning: { intervalScheme: "10x20/40", targetWatts: 150, targetRpm: 70 },
    };
    expect(patchRow(bike, parseRowPatch({ conditioning: { targetWatts: 160 } }), null).conditioning).toEqual({
      intervalScheme: "10x20/40",
      targetWatts: 160,
      targetRpm: 70,
    });
    expect(patchRow(bike, parseRowPatch({ conditioning: { targetRpm: null } }), null).conditioning).toEqual({
      intervalScheme: "10x20/40",
      targetWatts: 150,
      targetRpm: null,
    });
    expect(patchRow(bike, parseRowPatch({ conditioning: null }), null).conditioning).toBeNull();
    expect(patchRow(bike, parseRowPatch({ notes: "x" }), null).conditioning).toEqual(bike.conditioning);
  });

  it("newRow = the editor's default prescription plus the given fields", () => {
    const added = newRow("r_x", variantOf("back_extension", "bodyweight"), { sets: 2, notes: "45°" });
    expect(added).toMatchObject({ routineId: "r_x", exerciseId: "back_extension", modalityId: "bodyweight", sets: 2, notes: "45°", targetRir: 2 });
  });

  it("rowIndex and insertRow speak 1-based positions", () => {
    expect(rowIndex(["a", "b"], 2)).toBe(1);
    expect(() => rowIndex(["a", "b"], 3)).toThrow(/has 2 rows/);
    expect(insertRow(["a", "b"], "x", 1)).toEqual(["x", "a", "b"]);
    expect(insertRow(["a", "b"], "x", null)).toEqual(["a", "b", "x"]);
    expect(insertRow(["a", "b"], "x", 3)).toEqual(["a", "b", "x"]);
    expect(() => insertRow(["a", "b"], "x", 4)).toThrow(/1–3/);
  });
});
