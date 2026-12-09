import { describe, expect, it } from "vitest";
import {
  parseAddWeekBody,
  parseAssignmentBody,
  parseExercisePayloadBody,
  parseMirrorQuery,
  parseNewRowBody,
  parsePositiveInt,
  parseProgramInfoBody,
  parseRoutineBody,
  parseRoutineRow,
  parseRowPatch,
  parseStringField,
} from "./api-bodies";

describe("API body parsers", () => {
  it("parseRowPatch keeps only given keys and rejects typos and wrong types", () => {
    expect(parseRowPatch({ repMin: 10, notes: "x" })).toEqual({ repMin: 10, notes: "x" });
    expect(parseRowPatch({ targetRir: null })).toEqual({ targetRir: null });
    expect(() => parseRowPatch({ reps: 10 })).toThrow(/unknown field reps/);
    expect(() => parseRowPatch({ repMin: "10" })).toThrow(/repMin must be a number/);
    expect(() => parseRowPatch({ sets: null })).toThrow(/sets must be a number/);
    expect(() => parseRowPatch([1])).toThrow(/JSON object/);
    // Only the conditioning fields sent — the rest merge from the row.
    expect(parseRowPatch({ conditioning: { targetWatts: 150 } })).toEqual({ conditioning: { targetWatts: 150 } });
    expect(() => parseRowPatch({ conditioning: { watts: 150 } })).toThrow(/unknown field watts/);
    // GET rows carry the exercise name; it's accepted and ignored.
    expect(parseRowPatch({ exerciseName: "Squat", notes: "x" })).toEqual({ notes: "x" });
  });

  it("parseRoutineRow fills editor defaults and requires the core fields", () => {
    expect(parseRoutineRow({ exerciseId: "squat", modalityId: "barbell", sets: 3, restSeconds: 120 }, "r_x", 1)).toEqual({
      routineId: "r_x",
      order: 2,
      exerciseId: "squat",
      modalityId: "barbell",
      bandRole: null,
      unilateralMode: "bilateral",
      sets: 3,
      repMin: null,
      repMax: null,
      durationSeconds: null,
      restSeconds: 120,
      targetRir: null,
      supersetGroup: null,
      notes: "",
      conditioning: null,
    });
    expect(
      parseRoutineRow(
        { exerciseId: "echo_bike", modalityId: "cardio", sets: 1, restSeconds: 60, conditioning: { targetWatts: 150 } },
        "r_x",
        0,
      ).conditioning,
    ).toEqual({ intervalScheme: null, targetWatts: 150, targetRpm: null });
    expect(() => parseRoutineRow({ exerciseId: "squat", modalityId: "barbell", sets: 3 }, "r_x", 0)).toThrow(
      /rows\[0\]: restSeconds is required/,
    );
  });

  it("parseRoutineBody: create needs a name; replace needs name, notes and rows", () => {
    expect(parseRoutineBody({ name: "A" }, "", "create")).toEqual({ name: "A", notes: "", rows: [] });
    expect(() => parseRoutineBody({ name: "A" }, "r_x", "replace")).toThrow(/notes is required/);
    expect(() => parseRoutineBody({ name: "A", notes: "" }, "r_x", "replace")).toThrow(/rows is required/);
    expect(() => parseRoutineBody({ name: "A", notes: "", rows: {} }, "r_x", "replace")).toThrow(/rows must be an array/);
  });

  it("parseNewRowBody needs the variant; at is optional", () => {
    expect(parseNewRowBody({ row: { exerciseId: "squat", modalityId: "barbell" } })).toEqual({
      row: { exerciseId: "squat", modalityId: "barbell" },
      at: null,
    });
    expect(() => parseNewRowBody({ row: { exerciseId: "squat" } })).toThrow(/exerciseId and modalityId/);
  });

  it("small bodies", () => {
    expect(parseStringField({ routineId: "r_a" }, "routineId", "day")).toBe("r_a");
    expect(() => parseStringField({}, "routineId", "day")).toThrow(/routineId is required/);
    expect(parseAddWeekBody(null)).toBeUndefined();
    expect(parseAddWeekBody({ copyFromWeek: 2 })).toBe(2);
    expect(parseProgramInfoBody({ notes: "n" })).toEqual({ name: undefined, notes: "n" });
    expect(() => parseAssignmentBody({ programId: "p", clientId: "c" })).toThrow(/startDate is required/);
    expect(parsePositiveInt("3", "week")).toBe(3);
    expect(() => parsePositiveInt("0", "week")).toThrow(/positive whole number/);
    expect(() => parsePositiveInt("1e2", "week")).toThrow(/positive whole number/);
  });

  it("parseMirrorQuery takes nothing or test=1", () => {
    expect(parseMirrorQuery(new URLSearchParams(""))).toEqual({ includeTest: false });
    expect(parseMirrorQuery(new URLSearchParams("test=1"))).toEqual({ includeTest: true });
    expect(() => parseMirrorQuery(new URLSearchParams("test=yes"))).toThrow(/test must be 1/);
    expect(() => parseMirrorQuery(new URLSearchParams("tset=1"))).toThrow(/unknown query parameter tset/);
  });

  it("parseExercisePayloadBody defaults variant fields and checks types", () => {
    const payload = parseExercisePayloadBody({
      name: "X",
      aliases: [],
      cues: [],
      pattern: "squat",
      metricType: "reps",
      isCompound: true,
      scores: [{ muscleId: "quads", score: 10 }],
      modalities: [{ modalityId: "bodyweight", isDefault: true }],
    });
    expect(payload.modalities[0]).toEqual({
      modalityId: "bodyweight",
      isDefault: true,
      bandRoles: [],
      defaultUnilateralMode: "bilateral",
      requiredEquipment: [],
      pinRisk: false,
      loadFactorOverride: null,
      implements: null,
      loadIncludesBodyweight: false,
      notes: "",
    });
    const whole = { name: "X", aliases: [], cues: [], pattern: "squat", metricType: "reps", isCompound: true, scores: [], modalities: [] };
    expect(() => parseExercisePayloadBody({ ...whole, isCompound: "yes" })).toThrow(/isCompound must be a boolean/);
    // A PUT replaces the exercise whole: a missing list would wipe it.
    for (const key of ["scores", "modalities", "aliases", "cues"] as const) {
      const { [key]: _omit, ...partial } = whole;
      void _omit;
      expect(() => parseExercisePayloadBody(partial)).toThrow(new RegExp(`${key} is required`));
    }
  });
});
