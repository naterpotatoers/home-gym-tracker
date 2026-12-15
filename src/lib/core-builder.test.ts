import { describe, expect, it } from "vitest";
import {
  buildCircuit,
  builtCoreRoutineId,
  circuitSummary,
  CORE_GEAR,
  CORE_INTENSITIES,
  CORE_MAX_SECONDS,
  coreMoveOptions,
  coreRows,
  doseLabel,
  INTENSITY,
  isBuiltCoreRoutine,
  parseCoreBuild,
  swapMove,
  type CoreGear,
} from "./core-builder";
import { CORE_MENU } from "./data/core-menu";
import { isCoreRoutine } from "./data/core-routines";
import { seedSnapshot } from "./data/seed-snapshot";
import { variantKey } from "./exercise-catalog";
import { estimatedSeconds } from "./routine-time";
import { routineExerciseProblem } from "./validate";

const data = seedSnapshot();
const options = coreMoveOptions(data);
const ALL_GEAR = CORE_GEAR.map((g) => g.id);
/** Every on/off combination of the gear chips. */
const GEAR_SETS: CoreGear[][] = Array.from({ length: 2 ** ALL_GEAR.length }, (_, mask) =>
  ALL_GEAR.filter((_, i) => mask & (1 << i)),
);
const SEEDS = Array.from({ length: 25 }, (_, i) => i * 7919 + 1);

describe("coreMoveOptions", () => {
  it("joins every menu move with the seed catalog", () => {
    expect(options).toHaveLength(CORE_MENU.length);
    const woodchopper = options.find((o) => o.exerciseId === "woodchopper")!;
    expect(woodchopper).toMatchObject({
      name: "Band Woodchopper",
      metricType: "reps",
      unilateralMode: "single_side",
      bandRole: "resistance",
      requiredEquipment: ["monster_bands", "rack"],
    });
  });

  it("drops a move the catalog doesn't have, or whose dose doesn't fit its metric", () => {
    const withoutPlank = {
      ...data,
      exerciseModalities: data.exerciseModalities.filter((em) => em.exerciseId !== "plank"),
    };
    expect(coreMoveOptions(withoutPlank).some((o) => o.exerciseId === "plank")).toBe(false);
    const plankByReps = {
      ...data,
      exercises: data.exercises.map((e) => (e.id === "plank" ? { ...e, metricType: "reps" as const } : e)),
    };
    expect(coreMoveOptions(plankByReps).some((o) => o.exerciseId === "plank")).toBe(false);
  });
});

describe("buildCircuit + coreRows", () => {
  it("every intensity × gear × seed: short, valid, honest", () => {
    for (const intensity of CORE_INTENSITIES) {
      for (const gear of GEAR_SETS) {
        for (const seed of SEEDS) {
          const picks = buildCircuit(options, { intensity, gear, seed });
          const rows = coreRows("r_test_built_core", picks, intensity);
          const label = `${intensity} [${gear.join(",")}] seed ${seed}`;
          expect(rows, label).toHaveLength(INTENSITY[intensity].moves);
          expect(estimatedSeconds(rows), label).toBeLessThanOrEqual(CORE_MAX_SECONDS);
          expect(estimatedSeconds(rows), label).toBeGreaterThanOrEqual(180);
          expect(new Set(rows.map((r) => r.exerciseId)).size, label).toBe(rows.length);
          for (const row of rows) {
            expect(routineExerciseProblem(row), `${label} ${row.exerciseId}`).toBeNull();
            expect(row.repMax ?? 0, label).toBeLessThanOrEqual(15);
            expect(row.supersetGroup).toBe("A");
            expect(row.sets).toBe(INTENSITY[intensity].rounds);
          }
          // Only the gear switched on (plus the floor).
          const have = new Set(["floor", ...CORE_GEAR.filter((g) => gear.includes(g.id)).flatMap((g) => g.equipment)]);
          for (const pick of picks) {
            expect(pick.requiredEquipment.every((id) => have.has(id)), `${label} ${pick.exerciseId}`).toBe(true);
          }
        }
      }
    }
  });

  it("Hard covers all four jobs in circuit order; Easy and Medium keep the hold last", () => {
    const hard = buildCircuit(options, { intensity: "hard", gear: ALL_GEAR, seed: 3 });
    expect(hard.map((p) => p.job)).toEqual(["lower", "upper", "obliques", "stability"]);
    for (const intensity of ["easy", "medium"] as const) {
      for (const seed of SEEDS) {
        const jobs = buildCircuit(options, { intensity, gear: ALL_GEAR, seed }).map((p) => p.job);
        expect(jobs.at(-1)).toBe("stability");
      }
    }
  });

  it("Easy deals only level-1 moves; Hard none below level 2 when the gear allows", () => {
    for (const seed of SEEDS) {
      expect(buildCircuit(options, { intensity: "easy", gear: ALL_GEAR, seed }).every((p) => p.level === 1)).toBe(true);
      expect(buildCircuit(options, { intensity: "hard", gear: ALL_GEAR, seed }).every((p) => p.level >= 2)).toBe(true);
    }
  });

  it("same seed, same build; a new seed varies it", () => {
    const input = { intensity: "medium" as const, gear: ALL_GEAR, seed: 42 };
    expect(buildCircuit(options, input)).toEqual(buildCircuit(options, input));
    const builds = new Set(SEEDS.map((seed) => buildCircuit(options, { ...input, seed }).map((p) => p.exerciseId).join()));
    expect(builds.size).toBeGreaterThan(3);
  });

  it("steers clear of the last build when there's another choice", () => {
    for (const seed of SEEDS) {
      const last = buildCircuit(options, { intensity: "hard", gear: ALL_GEAR, seed });
      const avoid = last.map((p) => variantKey(p.exerciseId, p.modalityId));
      const next = buildCircuit(options, { intensity: "hard", gear: ALL_GEAR, seed: seed + 1, avoid });
      // Stability has three level 2–3 moves, so it always moves on; floor-only
      // jobs may have a single choice, so check the job with plenty.
      expect(avoid).not.toContain(variantKey(next[3].exerciseId, next[3].modalityId));
    }
  });

  it("swapMove re-deals one slot for the same job and keeps the rest", () => {
    const input = { intensity: "hard" as const, gear: ALL_GEAR, seed: 9 };
    const picks = buildCircuit(options, input);
    const swapped = swapMove(options, picks, 3, { ...input, seed: 10 });
    expect(swapped.slice(0, 3)).toEqual(picks.slice(0, 3));
    expect(swapped[3].job).toBe("stability");
    expect(swapped[3].exerciseId).not.toBe(picks[3].exerciseId);
    // Nothing else to deal: unchanged.
    const floorEasy = { intensity: "easy" as const, gear: [] as CoreGear[], seed: 1 };
    const easy = buildCircuit(options, floorEasy);
    const obliques = easy.findIndex((p) => p.job === "obliques");
    if (obliques >= 0) expect(swapMove(options, easy, obliques, floorEasy)).toEqual(easy);
  });
});

describe("circuitSummary", () => {
  it("says how long and where the rest goes", () => {
    const picks = buildCircuit(options, { intensity: "medium", gear: ALL_GEAR, seed: 5 });
    const rows = coreRows("r_x_built_core", picks, "medium");
    expect(circuitSummary(rows)).toMatch(/^~\d+ min · no rest between moves, 45 s after each round$/);
    expect(circuitSummary(rows.slice(0, 1))).toMatch(/^~\d+ min · 45 s after each round$/);
    expect(circuitSummary([])).toBe("");
  });
});

describe("doseLabel", () => {
  it("reads reps, per-side reps, holds and per-side holds", () => {
    const row = { repMin: null, repMax: null, durationSeconds: null, unilateralMode: "bilateral" as const };
    expect(doseLabel({ ...row, repMin: 10, repMax: 12 })).toBe("10–12 reps");
    expect(doseLabel({ ...row, repMin: 6, repMax: 6, unilateralMode: "single_side" })).toBe("6/side");
    expect(doseLabel({ ...row, durationSeconds: 30 })).toBe("30 s");
    expect(doseLabel({ ...row, durationSeconds: 20, unilateralMode: "single_side" })).toBe("20 s/side");
  });
});

describe("built core ids", () => {
  it("one per person, a core routine, recognisable", () => {
    const id = builtCoreRoutineId("nate");
    expect(id).toBe("r_nate_built_core");
    expect(isCoreRoutine({ id, name: "Core: Hard circuit" })).toBe(true);
    expect(isBuiltCoreRoutine(id)).toBe(true);
    expect(isBuiltCoreRoutine("r_abs_circuit_core")).toBe(false);
  });
});

describe("parseCoreBuild", () => {
  const move = (exerciseId: string, modalityId = "bodyweight") => ({ exerciseId, modalityId });

  it("accepts menu moves and an intensity", () => {
    const out = parseCoreBuild("hard", [move("hanging_leg_raise"), move("plank")], options);
    expect(out.intensity).toBe("hard");
    expect(out.picks.map((p) => p.exerciseId)).toEqual(["hanging_leg_raise", "plank"]);
  });

  it("refuses anything else with a readable message", () => {
    expect(() => parseCoreBuild("brutal", [move("plank")], options)).toThrow("Pick an intensity.");
    expect(() => parseCoreBuild("easy", [], options)).toThrow("1–4 moves");
    expect(() => parseCoreBuild("easy", "plank", options)).toThrow("1–4 moves");
    expect(() => parseCoreBuild("easy", [move("squat", "barbell")], options)).toThrow("isn't a core builder move");
    expect(() => parseCoreBuild("easy", [move("plank"), move("plank")], options)).toThrow("each exercise once");
    expect(() => parseCoreBuild("easy", [null], options)).toThrow("isn't a core builder move");
  });
});
