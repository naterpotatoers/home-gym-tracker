import { describe, expect, it } from "vitest";
import {
  isBandRole,
  isEquipmentId,
  isMetricType,
  isModalityId,
  isMovementPattern,
  isMuscleId,
  isSessionCondition,
  isUnilateralMode,
  finishProblem,
  isLocalPath,
  exercisePayloadProblem,
  normalizeExercisePayload,
  routineExerciseProblem,
  setListProblem,
  namedSetLogProblem,
  setLogProblem,
} from "./validate";

describe("write-path FK guards", () => {
  it("accepts known reference ids", () => {
    expect(isModalityId("barbell")).toBe(true);
    expect(isSessionCondition("good")).toBe(true);
    expect(isMuscleId("lats")).toBe(true);
    expect(isEquipmentId("rack")).toBe(true);
    expect(isMovementPattern("pull_h")).toBe(true);
    expect(isMetricType("time")).toBe(true);
    expect(isBandRole("assistance")).toBe(true);
    expect(isUnilateralMode("single_side")).toBe(true);
  });

  it("rejects unknown or stale ids", () => {
    expect(isModalityId("kettlebell")).toBe(false);
    expect(isSessionCondition("meh")).toBe(false);
    expect(isMuscleId("delts")).toBe(false); // split into front/side/rear
    expect(isMuscleId("")).toBe(false);
    expect(isEquipmentId("cable_stack")).toBe(false);
    expect(isMovementPattern("push")).toBe(false);
    expect(isMetricType("weight")).toBe(false);
    expect(isBandRole("support")).toBe(false);
    expect(isUnilateralMode("unilateral")).toBe(false);
  });
});

describe("setListProblem", () => {
  const at = (id: string, position: number) => ({ id, position });
  it("accepts 1..n in any order", () => {
    expect(setListProblem([at("b", 2), at("a", 1)])).toBeNull();
    expect(setListProblem([])).toBeNull();
  });
  it("rejects gaps, duplicates, zero-based, and repeated ids", () => {
    expect(setListProblem([at("a", 1), at("b", 3)])).not.toBeNull();
    expect(setListProblem([at("a", 1), at("b", 1)])).not.toBeNull();
    expect(setListProblem([at("a", 0), at("b", 1)])).not.toBeNull();
    expect(setListProblem([at("a", 1), at("a", 2)])).not.toBeNull();
  });
});

describe("finishProblem", () => {
  const ok = { durationMinutes: 45, notes: "", rpe: 7, condition: "good" as const };
  it("accepts a normal check-in and an empty one", () => {
    expect(finishProblem(ok)).toBeNull();
    expect(finishProblem({ durationMinutes: null, notes: "", rpe: null, condition: null })).toBeNull();
  });
  it("rejects out-of-range values", () => {
    expect(finishProblem({ ...ok, rpe: 11 })).not.toBeNull();
    expect(finishProblem({ ...ok, rpe: 6.5 })).not.toBeNull();
    expect(finishProblem({ ...ok, durationMinutes: -1 })).not.toBeNull();
    expect(finishProblem({ ...ok, condition: "meh" as never })).not.toBeNull();
  });
});

describe("isLocalPath", () => {
  it("allows in-app paths only", () => {
    expect(isLocalPath("/workout/session/s_1")).toBe(true);
    expect(isLocalPath("//evil.example")).toBe(false);
    expect(isLocalPath("/\\evil.example")).toBe(false);
    expect(isLocalPath("https://evil.example")).toBe(false);
  });
});

describe("routineExerciseProblem", () => {
  const ok = {
    routineId: "r",
    order: 1,
    exerciseId: "squat",
    modalityId: "barbell",
    bandRole: null,
    unilateralMode: "bilateral",
    sets: 3,
    repMin: 8,
    repMax: 10,
    durationSeconds: null,
    restSeconds: 90,
    targetRir: 2,
    supersetGroup: null,
    notes: "",
    conditioning: null,
  } as const;
  it("accepts a normal prescription", () => {
    expect(routineExerciseProblem({ ...ok })).toBeNull();
    expect(routineExerciseProblem({ ...ok, supersetGroup: "A" })).toBeNull();
  });
  it("rejects bad ranges and ids", () => {
    expect(routineExerciseProblem({ ...ok, repMin: 12 })).not.toBeNull();
    expect(routineExerciseProblem({ ...ok, sets: 0 })).not.toBeNull();
    expect(routineExerciseProblem({ ...ok, restSeconds: -5 })).not.toBeNull();
    expect(routineExerciseProblem({ ...ok, targetRir: 2.5 })).not.toBeNull();
    expect(routineExerciseProblem({ ...ok, modalityId: "kettlebell" as never })).not.toBeNull();
    expect(routineExerciseProblem({ ...ok, supersetGroup: "" })).not.toBeNull();
  });
  it("checks a bike row's scheme and targets (the DB CHECK's rules)", () => {
    const bike = (c: object) => ({ ...ok, conditioning: { intervalScheme: null, targetWatts: null, targetRpm: null, ...c } });
    expect(routineExerciseProblem(bike({ intervalScheme: "8x20/10", targetWatts: 200 }))).toBeNull();
    expect(routineExerciseProblem(bike({ targetRpm: 55 }))).toBeNull();
    expect(routineExerciseProblem(bike({ intervalScheme: "20/10" }))).not.toBeNull();
    expect(routineExerciseProblem(bike({ targetWatts: 0 }))).not.toBeNull();
    expect(routineExerciseProblem(bike({ targetRpm: 300 }))).not.toBeNull();
  });
  // "99x999/999" fits the scheme text but is 55 hours: its sets would be
  // longer than a set may be, failing every later save of the session.
  it("refuses an interval piece longer than four hours", () => {
    const bike = (intervalScheme: string) => ({
      ...ok,
      conditioning: { intervalScheme, targetWatts: null, targetRpm: null },
    });
    expect(routineExerciseProblem(bike("99x999/999"))).toMatch(/at most 4 hours/);
    expect(routineExerciseProblem(bike("99x60/60"))).toBeNull(); // 3.3 h
    expect(routineExerciseProblem(bike("10x240/120"))).toBeNull(); // an hour
  });
});

describe("setLogProblem (whole-number columns)", () => {
  const lift = {
    id: "sl", sessionId: "s", exerciseId: "bench_press", modalityId: "dumbbell", position: 4, setNumber: 2,
    unilateralMode: "bilateral", side: null, reps: 8, weightLbs: 42.5, addedWeightLbs: null,
    bandId: null, bandRole: null, durationSeconds: null, distanceFeet: null, rir: null,
    isWarmup: false, completed: true, notes: "", conditioning: null,
  } as const;

  it("takes whole reps, seconds and feet; pounds may be fractional", () => {
    expect(setLogProblem(lift)).toBeNull();
    expect(setLogProblem({ ...lift, reps: null, durationSeconds: 30, distanceFeet: 120 })).toBeNull();
  });

  // reps/seconds/feet are int columns: a fraction used to reach Postgres and
  // fail the whole list's sync with a raw type error.
  it("refuses a fraction in each, in words", () => {
    expect(setLogProblem({ ...lift, reps: 8.5 })).toMatch(/Reps must be a whole number/);
    expect(setLogProblem({ ...lift, durationSeconds: 30.5 })).toMatch(/Seconds must be a whole number/);
    expect(setLogProblem({ ...lift, distanceFeet: 99.9 })).toMatch(/feet must be a whole number/);
    expect(setLogProblem({ ...lift, rir: 1.5 })).toMatch(/RIR must be a whole number/);
  });

  it("names the set, since a sync sends the whole list", () => {
    expect(namedSetLogProblem(lift)).toBeNull();
    expect(namedSetLogProblem({ ...lift, reps: 8.5 })).toMatch(/^bench press, set 2: Reps must be/);
  });
});

describe("setLogProblem (conditioning)", () => {
  const base = {
    id: "sl", sessionId: "s", exerciseId: "echo_bike", modalityId: "cardio", position: 1, setNumber: 1,
    unilateralMode: "bilateral", side: null, reps: null, weightLbs: null, addedWeightLbs: null,
    bandId: null, bandRole: null, durationSeconds: 240, distanceFeet: null, rir: null,
    isWarmup: false, completed: true, notes: "",
  } as const;
  const log = { intervalScheme: "8x20/10", targetWatts: 200, targetRpm: null, avgWatts: 182, maxWatts: 410, avgRpm: 64, calories: 38 };
  it("accepts a console readout", () => {
    expect(setLogProblem({ ...base, conditioning: log })).toBeNull();
    expect(setLogProblem({ ...base, conditioning: null })).toBeNull();
  });
  it("rejects impossible readings", () => {
    expect(setLogProblem({ ...base, conditioning: { ...log, avgWatts: -1 } })).not.toBeNull();
    expect(setLogProblem({ ...base, conditioning: { ...log, calories: 1.5 } })).not.toBeNull();
    expect(setLogProblem({ ...base, conditioning: { ...log, intervalScheme: "bad" } })).not.toBeNull();
  });
  it("takes an effort of 1–10, or none", () => {
    for (const effort of [undefined, null, 1, 10]) {
      expect(setLogProblem({ ...base, conditioning: { ...log, effort } }), String(effort)).toBeNull();
    }
    for (const effort of [0, 11, 5.5]) {
      expect(setLogProblem({ ...base, conditioning: { ...log, effort } }), String(effort)).not.toBeNull();
    }
  });
});

describe("exercisePayloadProblem — cues", () => {
  const payload = (cues: string[]) => ({
    name: "Squat",
    aliases: [],
    cues,
    pattern: "squat" as const,
    metricType: "reps" as const,
    isCompound: true,
    scores: [{ muscleId: "quads" as const, score: 10 }],
    modalities: [],
  });
  it("allows up to three short cues", () => {
    expect(exercisePayloadProblem(payload([]))).toBeNull();
    expect(exercisePayloadProblem(payload(["Brace.", "Knees out.", "Drive up."]))).toBeNull();
  });
  it("rejects a fourth or an over-long cue", () => {
    expect(exercisePayloadProblem(payload(["a", "b", "c", "d"]))).toMatch(/Too many cues/);
    expect(exercisePayloadProblem(payload(["x".repeat(91)]))).toMatch(/too long/);
  });
  it("validates what's saved: blanks and repeats are cleaned before counting", () => {
    const clean = normalizeExercisePayload({
      ...payload(["Brace.", "  ", "Knees  out.", "brace.", "Drive up."]),
      name: "  Back   Squat ",
      aliases: [" High-bar  squat "],
    });
    expect(clean).toMatchObject({
      name: "Back Squat",
      aliases: ["High-bar squat"],
      cues: ["Brace.", "Knees out.", "Drive up."],
    });
    expect(exercisePayloadProblem(clean)).toBeNull();
  });
});
