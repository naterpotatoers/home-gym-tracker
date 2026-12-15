import { describe, expect, it } from "vitest";
import { isFinisherRoutine } from "./built-in-routines";
import { addedFinishers, finisherGroups, finisherOptions, finisherPrescriptions, type FinisherOption } from "./care";
import { builtCoreRoutineId } from "./core-builder";
import { isCareRoutine } from "./data/care-routines";
import { seedSnapshot } from "./data/seed-snapshot";
import { buildGymData } from "./gym-data";
import type { RoutineExercise, SetLog } from "./types";

const data = seedSnapshot();
const LEGS = ["r_knee_care", "r_hip_glute_care", "r_achilles_hamstring_care", "r_low_back_care"];
const UPPER = ["r_shoulder_care", "r_posture_care"];

describe("isCareRoutine", () => {
  it("matches the built-ins by id and hand-made ones by name", () => {
    expect(isCareRoutine({ id: "r_knee_care", name: "Knee" })).toBe(true);
    expect(isCareRoutine({ id: "r_custom", name: "Care: Wrists" })).toBe(true);
    expect(isCareRoutine({ id: "r_upper", name: "Upper A" })).toBe(false);
  });
});

describe("finisherOptions", () => {
  const suggestedIds = (sessionId: string) =>
    finisherOptions(data, sessionId)
      .filter((o) => o.suggested)
      .map((o) => o.id);

  it("suggests lower-body care for a lower session", () => {
    const out = suggestedIds("s_nate_0715");
    expect(out.length).toBeGreaterThan(0);
    expect(LEGS).toContain(out[0]);
  });

  it("suggests upper-body care for an upper session", () => {
    const out = suggestedIds("s_nate_0727");
    expect(out.length).toBeGreaterThan(0);
    expect(UPPER).toContain(out[0]);
  });

  it("lists every care routine once, suggestions first, without the prefix", () => {
    const out = finisherOptions(data, "s_nate_0715");
    const finishers = data.routines.filter(isFinisherRoutine).map((r) => r.id);
    expect(out.map((o) => o.id).sort()).toEqual([...finishers].sort());
    const firstPlain = out.findIndex((o) => !o.suggested);
    expect(out.slice(firstPlain).every((o) => !o.suggested)).toBe(true);
    expect(out.every((o) => !/^(care|core)\s*:/i.test(o.name))).toBe(true);
    expect(out.every((o) => o.prescriptions.length > 0)).toBe(true);
    expect(out.every((o) => o.minutes >= 1 && o.minutes <= 10)).toBe(true);
  });

  it("suggests the one best care match", () => {
    const out = finisherOptions(data, "s_nate_0715").filter((o) => o.suggested);
    expect(out.map((o) => o.kind)).toEqual(["care"]);
  });

  it("never lists a core routine — core work comes from the builder", () => {
    const withCore = buildGymData({
      ...data,
      routines: [
        ...data.routines,
        { id: "r_abs_circuit_core", name: "Core: Abs Circuit", notes: "" },
        { id: builtCoreRoutineId("nate"), name: "Core: Hard circuit", notes: "" },
      ],
      routineExercises: [...data.routineExercises, ...plankRows("r_abs_circuit_core"), ...plankRows(builtCoreRoutineId("nate"))],
    });
    const out = finisherOptions(withCore, "s_nate_0715");
    expect(out.some((o) => o.kind === "core" || o.id.endsWith("_core"))).toBe(false);
  });

  it("ranks on the whole plan, not just logged sets", () => {
    const session = data.sessions.find((s) => s.id === "s_nate_0715")!;
    const planned = {
      ...data,
      setsBySession: new Map([
        ...data.setsBySession,
        [session.id, (data.setsBySession.get(session.id) ?? []).map((s) => ({ ...s, completed: false }))],
      ]),
    };
    expect(finisherOptions(planned, session.id).some((o) => o.suggested)).toBe(true);
  });

  it("drops a finisher once all its exercises are in the session", () => {
    const sessionId = "s_nate_0715";
    const knee = data.exercisesByRoutine.get("r_knee_care") ?? [];
    const template = data.setsBySession.get(sessionId)![0];
    const withKnee = {
      ...data,
      setsBySession: new Map([
        ...data.setsBySession,
        [
          sessionId,
          [
            ...data.setsBySession.get(sessionId)!,
            ...knee.map((rx, i) => ({
              ...template,
              id: `sl_knee_${i}`,
              exerciseId: rx.exerciseId,
              modalityId: rx.modalityId,
            })),
          ],
        ],
      ]),
    };
    const ids = finisherOptions(withKnee, sessionId).map((o) => o.id);
    expect(ids).not.toContain("r_knee_care");
    expect(ids.length).toBe(data.routines.filter(isFinisherRoutine).length - 1);
  });

  it("offers nothing during a care session or for an unknown one", () => {
    const careSession = data.sessions.find((s) => {
      const routine = s.routineId ? data.routineById.get(s.routineId) : undefined;
      return routine !== undefined && isCareRoutine(routine);
    });
    if (careSession) expect(finisherOptions(data, careSession.id)).toEqual([]);
    expect(finisherOptions(data, "nope")).toEqual([]);
  });
});

describe("addedFinishers", () => {
  const sessionId = "s_nate_0715";
  const session = data.sessionById.get(sessionId)!;
  const template = data.setsBySession.get(sessionId)![0];
  const withSets = (gym: typeof data, rows: readonly RoutineExercise[]): SetLog[] => [
    ...gym.setsBySession.get(sessionId)!,
    ...rows.map((rx, i) => ({ ...template, id: `sl_added_${i}`, exerciseId: rx.exerciseId, modalityId: rx.modalityId })),
  ];

  it("finds a care finisher appended to the session, with its rows", () => {
    const knee = data.exercisesByRoutine.get("r_knee_care") ?? [];
    const out = addedFinishers(data, session, withSets(data, knee));
    expect(out.map((f) => f.id)).toEqual(["r_knee_care"]);
    expect(out[0].prescriptions).toEqual(knee);
  });

  it("finds nothing in a session with no finisher", () => {
    expect(addedFinishers(data, session, data.setsBySession.get(sessionId)!)).toEqual([]);
  });

  it("counts a core routine only as this person's own build", () => {
    const mine = builtCoreRoutineId("nate");
    const theirs = builtCoreRoutineId("lidia");
    const gym = buildGymData({
      ...data,
      routines: [
        ...data.routines,
        { id: mine, name: "Core: Hard circuit", notes: "" },
        { id: theirs, name: "Core: Easy circuit", notes: "" },
        { id: "r_abs_circuit_core", name: "Core: Abs Circuit", notes: "" },
      ],
      routineExercises: [
        ...data.routineExercises,
        ...plankRows(mine),
        ...plankRows(theirs),
        ...plankRows("r_abs_circuit_core"),
      ],
    });
    const out = addedFinishers(gym, session, withSets(gym, plankRows(mine)));
    expect(out.map((f) => f.id)).toEqual([mine]);
  });

  it("finisherPrescriptions namespaces superset labels by finisher", () => {
    const rows = finisherPrescriptions({ id: "r_x_built_core", prescriptions: plankRows("r_x_built_core") });
    expect(rows.map((r) => r.supersetGroup)).toEqual(["r_x_built_core:A", "r_x_built_core:A"]);
  });
});

/** A two-move core circuit (plank + dead bug, superset A) under `routineId`. */
function plankRows(routineId: string): RoutineExercise[] {
  const row = (order: number, exerciseId: string, extra: Partial<RoutineExercise>): RoutineExercise => ({
    routineId,
    order,
    exerciseId,
    modalityId: "bodyweight",
    bandRole: null,
    unilateralMode: "bilateral",
    sets: 3,
    repMin: null,
    repMax: null,
    durationSeconds: null,
    restSeconds: 45,
    targetRir: null,
    supersetGroup: "A",
    notes: "",
    conditioning: null,
    ...extra,
  });
  return [row(1, "plank", { durationSeconds: 30 }), row(2, "dead_bug", { repMin: 6, repMax: 6 })];
}

describe("finisherOptions with the bike warm-up", () => {
  it("still offers an Echo Bike finisher when the session opened on the bike", () => {
    const sessionId = "s_nate_0715";
    const template = data.setsBySession.get(sessionId)![0];
    const echoRow = {
      routineId: "r_echo",
      order: 1,
      exerciseId: "echo_bike",
      modalityId: "cardio" as const,
      bandRole: null,
      unilateralMode: "bilateral" as const,
      sets: 1,
      repMin: null,
      repMax: null,
      durationSeconds: 240,
      restSeconds: 60,
      targetRir: null,
      supersetGroup: null,
      notes: "",
      conditioning: { intervalScheme: "8x20/10", targetWatts: 200, targetRpm: null },
    };
    const withWarmup = buildGymData({
      ...data,
      routines: [...data.routines, { id: "r_echo", name: "Echo 20/10", notes: "" }],
      routineExercises: [...data.routineExercises, echoRow],
      setLogs: [
        ...data.setLogs,
        { ...template, id: "sl_warm", exerciseId: "echo_bike", modalityId: "cardio", isWarmup: true },
      ],
    });
    const ids = finisherOptions(withWarmup, sessionId).map((o) => o.id);
    expect(ids).toContain("r_echo");
  });
});


describe("finisherGroups (the continue prompt)", () => {
  const option = (id: string, kind: FinisherOption["kind"], suggested = false): FinisherOption => ({
    id,
    name: id,
    kind,
    suggested,
    minutes: 6,
    prescriptions: [],
  });

  it("suggested first with kind-tagged names, then care, core, conditioning untagged", () => {
    const groups = finisherGroups([
      option("Knee", "care", true),
      option("Obliques", "core", true),
      option("Echo 20/10", "conditioning"),
      option("Stability", "core"),
      option("Ankle", "care"),
    ]);
    expect(groups).toEqual([
      {
        label: "Suggested finishers",
        options: [
          { id: "Knee", text: "Care: Knee · ~6 min" },
          { id: "Obliques", text: "Core: Obliques · ~6 min" },
        ],
      },
      { label: "Care & mobility", options: [{ id: "Ankle", text: "Ankle · ~6 min" }] },
      { label: "Core", options: [{ id: "Stability", text: "Stability · ~6 min" }] },
      { label: "Conditioning", options: [{ id: "Echo 20/10", text: "Echo 20/10 · ~6 min" }] },
    ]);
  });

  it("drops empty groups", () => {
    expect(finisherGroups([option("Ankle", "care")]).map((g) => g.label)).toEqual(["Care & mobility"]);
    expect(finisherGroups([])).toEqual([]);
  });
});
