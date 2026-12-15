import { describe, expect, it } from "vitest";
import { builtCoreName, builtCoreRoutineId, coreMoveOptions, coreRows } from "./core-builder";
import { seedSnapshot } from "./data/seed-snapshot";
import { variantKey } from "./exercise-catalog";
import { buildGymData } from "./gym-data";
import { livePerson } from "./live-session";
import type { Session, SetLog } from "./types";

const seed = seedSnapshot();

const session = (id: string, date: string, status: Session["status"]): Session => ({
  id,
  clientId: "gabriel",
  date,
  assignmentId: null,
  routineId: null,
  durationMinutes: null,
  rpe: null,
  condition: null,
  status,
  notes: "",
});

const deadlift = (sessionId: string, reps: number, completed = true, isWarmup = false): SetLog => ({
  id: `sl_${sessionId}`,
  sessionId,
  exerciseId: "deadlift",
  modalityId: "barbell",
  position: 1,
  setNumber: 1,
  unilateralMode: "bilateral",
  side: null,
  reps,
  weightLbs: 200,
  addedWeightLbs: null,
  bandId: null,
  bandRole: null,
  durationSeconds: null,
  distanceFeet: null,
  rir: 1,
  isWarmup,
  completed,
  notes: "",
  conditioning: null,
});

describe("livePerson stalls", () => {
  const dates = ["2026-10-20", "2026-10-27", "2026-11-03", "2026-11-10"];
  const history = dates.map((d, i) => session(`s_dl_${i}`, d, "completed"));
  const build = (status: Session["status"], isWarmup = false) =>
    buildGymData({
      ...seed,
      sessions: [...seed.sessions, ...history, session("s_today", "2026-11-17", status)],
      setLogs: [
        ...seed.setLogs,
        ...history.map((s) => deadlift(s.id, 5)),
        deadlift("s_today", 5, false, isWarmup),
      ],
    });

  it("flags a stalled lift in a planned session", () => {
    const data = build("planned");
    const person = livePerson(data, data.sessionById.get("s_today")!);
    expect(Object.keys(person.stalls)).toEqual([variantKey("deadlift", "barbell")]);
  });

  it("nothing once the session is completed, or for warm-up sets", () => {
    const done = build("completed");
    expect(livePerson(done, done.sessionById.get("s_today")!).stalls).toEqual({});
    const warm = build("planned", true);
    expect(livePerson(warm, warm.sessionById.get("s_today")!).stalls).toEqual({});
  });
});

describe("livePerson bike history", () => {
  it("carries the person's past bike pieces, this session's left out", () => {
    const bike = (sessionId: string, avgWatts: number): SetLog => ({
      ...deadlift(sessionId, 1),
      id: `sl_bike_${sessionId}`,
      exerciseId: "echo_bike",
      modalityId: "cardio",
      reps: null,
      weightLbs: null,
      rir: null,
      durationSeconds: 240,
      isWarmup: true,
      conditioning: {
        intervalScheme: "8x20/10",
        targetWatts: null,
        targetRpm: null,
        avgWatts,
        maxWatts: null,
        avgRpm: null,
        calories: null,
        effort: 6,
      },
    });
    const data = buildGymData({
      ...seed,
      sessions: [...seed.sessions, session("s_then", "2026-11-10", "completed"), session("s_now", "2026-11-17", "planned")],
      setLogs: [...seed.setLogs, bike("s_then", 150), bike("s_now", 160)],
    });
    expect(livePerson(data, data.sessionById.get("s_now")!).bikeHistory).toEqual([
      { sessionId: "s_then", setNumber: 1, shape: "8x20/10", warmup: true, date: "2026-11-10", avgWatts: 150, effort: 6 },
    ]);
  });
});

describe("livePerson core builder and added finishers", () => {
  const options = coreMoveOptions(seed);
  const pick = (id: string) => options.find((o) => o.exerciseId === id && o.modalityId === "bodyweight")!;
  const buildId = builtCoreRoutineId("gabriel");
  const rows = coreRows(buildId, [pick("reverse_crunch"), pick("dead_bug")], "easy");
  const withBuild = (routineId: string | null, sets: SetLog[], status: Session["status"] = "planned") =>
    buildGymData({
      ...seed,
      routines: [...seed.routines, { id: buildId, name: builtCoreName("easy"), notes: "" }],
      routineExercises: [...seed.routineExercises, ...rows],
      sessions: [...seed.sessions, { ...session("s_now", "2026-12-14", status), routineId }],
      setLogs: [...seed.setLogs, ...sets],
    });
  const setOf = (exerciseId: string, position: number): SetLog => ({
    ...deadlift("s_now", 10, false),
    id: `sl_now_${position}`,
    exerciseId,
    modalityId: "bodyweight",
    position,
    weightLbs: null,
    rir: null,
  });

  it("offers the builder in a lifting session, with the person's last build to steer from", () => {
    const data = withBuild("r_full_a", [deadlift("s_now", 5, false)]);
    const person = livePerson(data, data.sessionById.get("s_now")!);
    expect(person.coreBuilder?.moves).toHaveLength(options.length);
    expect(person.coreBuilder?.lastBuild).toEqual(["reverse_crunch|bodyweight", "dead_bug|bodyweight"]);
    expect(person.addedFinishers).toEqual([]);
  });

  it("hands back an appended build, so a reload keeps it a circuit", () => {
    const data = withBuild("r_full_a", [deadlift("s_now", 5, false), setOf("reverse_crunch", 2), setOf("dead_bug", 3)]);
    const person = livePerson(data, data.sessionById.get("s_now")!);
    expect(person.addedFinishers).toEqual([{ id: buildId, prescriptions: rows }]);
  });

  it("no builder in core or care work, or once the session is done", () => {
    const core = withBuild(buildId, [setOf("reverse_crunch", 1)]);
    expect(livePerson(core, core.sessionById.get("s_now")!).coreBuilder).toBeNull();
    const care = withBuild("r_knee_care", []);
    expect(livePerson(care, care.sessionById.get("s_now")!).coreBuilder).toBeNull();
    const done = withBuild("r_full_a", [], "completed");
    expect(livePerson(done, done.sessionById.get("s_now")!).coreBuilder).toBeNull();
  });
});
