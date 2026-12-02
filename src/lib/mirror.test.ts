import { describe, expect, it } from "vitest";
import { re } from "./data/routine-builder";
import { seedSnapshot } from "./data/seed-snapshot";
import { buildGymData } from "./gym-data";
import { isTestClientId, mirrorBoard, MIRROR_VERSION, targetLine } from "./mirror";
import { plannedSessionFromRoutine } from "./planning";
import { conditioningSetLabel } from "./session-labels";
import type { Session, SetLog } from "./types";

const seed = seedSnapshot();
const TODAY = "2026-12-02";
const YESTERDAY = "2026-12-01";
const [alpha, beta] = seed.clients;
const ROUTINE = "r_mirror_test";

// A lift, then a superset pair, then one more move: enough to see the
// interleave and where rest does and doesn't start.
const rows = [
  re(ROUTINE, 1, "bench_press", "barbell", { sets: 2, repMin: 5, repMax: 8, restSeconds: 180, targetRir: 1, notes: "Pause on the chest." }),
  re(ROUTINE, 2, "hanging_knee_raise", "bodyweight", { sets: 2, repMin: 10, repMax: 15, restSeconds: 45, supersetGroup: "A" }),
  re(ROUTINE, 3, "hollow_hold", "bodyweight", { sets: 2, durationSeconds: 20, restSeconds: 45, supersetGroup: "A" }),
  re(ROUTINE, 4, "calf_raise", "bodyweight", { sets: 1, repMin: 12, repMax: 12, restSeconds: 60 }),
];

const session = (
  id: string,
  clientId: string,
  o: Partial<Session> = {},
): Session => ({
  id,
  clientId,
  date: TODAY,
  assignmentId: null,
  routineId: ROUTINE,
  durationMinutes: null,
  rpe: null,
  condition: null,
  status: "planned",
  notes: "",
  ...o,
});

const set = (id: string, sessionId: string, position: number, o: Partial<SetLog>): SetLog => ({
  id,
  sessionId,
  exerciseId: "bench_press",
  modalityId: "barbell",
  position,
  setNumber: 1,
  unilateralMode: "bilateral",
  side: null,
  reps: null,
  weightLbs: null,
  addedWeightLbs: null,
  bandId: null,
  bandRole: null,
  durationSeconds: null,
  distanceFeet: null,
  rir: null,
  isWarmup: false,
  completed: false,
  notes: "",
  conditioning: null,
  ...o,
});

/** The routine's seven sets, stored grouped by exercise as the app stores
 *  them. `done` marks set ids completed. */
function routineSets(sessionId: string, done: readonly string[] = []): SetLog[] {
  const plan: [string, Partial<SetLog>][] = [
    ["bench1", { reps: 8, weightLbs: 135, setNumber: 1 }],
    ["bench2", { reps: 8, weightLbs: 135, setNumber: 2 }],
    ["knee1", { exerciseId: "hanging_knee_raise", modalityId: "bodyweight", reps: 15, setNumber: 1 }],
    ["knee2", { exerciseId: "hanging_knee_raise", modalityId: "bodyweight", reps: 15, setNumber: 2 }],
    ["hollow1", { exerciseId: "hollow_hold", modalityId: "bodyweight", durationSeconds: 20, setNumber: 1 }],
    ["hollow2", { exerciseId: "hollow_hold", modalityId: "bodyweight", durationSeconds: 20, setNumber: 2 }],
    ["calf1", { exerciseId: "calf_raise", modalityId: "bodyweight", reps: 12, setNumber: 1 }],
  ];
  return plan.map(([key, o], i) =>
    set(`${sessionId}_${key}`, sessionId, i + 1, { ...o, completed: done.includes(key) }),
  );
}

function build(sessions: Session[], setLogs: SetLog[]) {
  return buildGymData({
    ...seed,
    routines: [...seed.routines, { id: ROUTINE, name: "Mirror Test", notes: "" }],
    routineExercises: [...seed.routineExercises, ...rows],
    sessions: [...seed.sessions, ...sessions],
    setLogs: [...seed.setLogs, ...setLogs],
  });
}

describe("mirrorBoard: which sessions", () => {
  it("lists only sessions that are planned and dated today", () => {
    const data = build(
      [
        session("s_now", alpha.id),
        session("s_old", alpha.id, { date: YESTERDAY }),
        session("s_done", beta.id, { status: "completed" }),
        session("s_skip", beta.id, { status: "skipped" }),
      ],
      routineSets("s_now"),
    );
    const board = mirrorBoard(data, TODAY);
    expect(board.v).toBe(MIRROR_VERSION);
    expect(board.date).toBe(TODAY);
    expect(board.sessions.map((s) => s.id)).toEqual(["s_now"]);
  });

  it("is empty, not an error, when nobody trains", () => {
    expect(mirrorBoard(seed, TODAY)).toEqual({ v: MIRROR_VERSION, date: TODAY, sessions: [] });
  });

  it("leaves the e2e suite's people out unless asked", () => {
    const data = build(
      [session("s_real", alpha.id), session("s_test", "e2e_abc12345_alpha")],
      [...routineSets("s_real"), ...routineSets("s_test")],
    );
    expect(mirrorBoard(data, TODAY).sessions.map((s) => s.id)).toEqual(["s_real"]);
    expect(mirrorBoard(data, TODAY, { includeTest: true }).sessions.map((s) => s.id).sort()).toEqual([
      "s_real",
      "s_test",
    ]);
    expect(isTestClientId("e2e_abc12345_alpha")).toBe(true);
    expect(isTestClientId(alpha.id)).toBe(false);
  });

  it("keeps people in one order from poll to poll", () => {
    const sessions = [session("s_b", beta.id), session("s_a", alpha.id)];
    const sets = [...routineSets("s_a"), ...routineSets("s_b")];
    const names = (list: Session[]) => mirrorBoard(build(list, sets), TODAY).sessions.map((s) => s.name);
    expect(names(sessions)).toEqual(names([...sessions].reverse()));
  });
});

describe("mirrorBoard: one session", () => {
  const board = (done: readonly string[] = []) =>
    mirrorBoard(build([session("s1", alpha.id)], routineSets("s1", done)), TODAY).sessions[0];
  const ids = (s: ReturnType<typeof board>) => s.sets.map((x) => x.id.replace("s1_", ""));

  it("names the person, the routine and the progress", () => {
    const s = board(["bench1"]);
    expect(s).toMatchObject({
      id: "s1",
      clientId: alpha.id,
      name: alpha.firstName,
      color: alpha.color,
      routine: "Mirror Test",
      done: 1,
      total: 7,
    });
  });

  it("puts the sets in performance order: superset partners take turns", () => {
    expect(ids(board())).toEqual(["bench1", "bench2", "knee1", "hollow1", "knee2", "hollow2", "calf1"]);
  });

  it("points at the first unfinished set in that order", () => {
    expect(board().currentId).toBe("s1_bench1");
    expect(board(["bench1", "bench2", "knee1"]).currentId).toBe("s1_hollow1");
    // A set done out of order doesn't move the pointer past an earlier one.
    expect(board(["bench2"]).currentId).toBe("s1_bench1");
    expect(board(["bench1", "bench2", "knee1", "knee2", "hollow1", "hollow2", "calf1"]).currentId).toBeNull();
  });

  it("gives each set the rest that follows it", () => {
    const rest = Object.fromEntries(board().sets.map((x) => [x.id.replace("s1_", ""), x.restAfter]));
    expect(rest).toEqual({
      bench1: 180,
      bench2: 180,
      // Inside the superset the partner is the rest…
      knee1: null,
      hollow1: null,
      knee2: null,
      // …and the row's rest applies once the pair hands on.
      hollow2: 45,
      // Nothing follows the last set.
      calf1: null,
    });
  });

  it("carries the exercise, its implement, the set count, cues and the row's note", () => {
    const [bench1, , knee1] = board().sets;
    expect(bench1).toMatchObject({
      exercise: "Bench Press",
      implement: "Barbell",
      setNumber: 1,
      setCount: 2,
      warmup: false,
      note: "Pause on the chest.",
      completed: false,
    });
    expect(bench1.cues).toEqual([...(seed.exerciseById.get("bench_press")?.cues ?? [])]);
    expect(bench1.cues.length).toBeLessThanOrEqual(3);
    expect(knee1).toMatchObject({ exercise: "Hanging Knee Raise", implement: "", setNumber: 1, setCount: 2 });
  });

  it("gives a set added mid-session no note and the default rest", () => {
    const extra = set("s1_extra", "s1", 2, { exerciseId: "face_pull", modalityId: "band", bandId: "band_blue", bandRole: "resistance", reps: 15 });
    const sets = routineSets("s1").map((x) => (x.position >= 2 ? { ...x, position: x.position + 1 } : x));
    const s = mirrorBoard(build([session("s1", alpha.id)], [...sets, extra]), TODAY).sessions[0];
    const added = s.sets.find((x) => x.id === "s1_extra")!;
    expect(added).toMatchObject({ exercise: "Face Pull", implement: "Band", note: "", restAfter: 90, setCount: 1 });
    expect(added.target).toBe("15 reps · blue band");
  });

  it("reads a session built by the app's own planner", () => {
    const { session: planned, sets } = plannedSessionFromRoutine(seed, alpha.id, "r_upper_bb", null, TODAY);
    const data = buildGymData({ ...seed, sessions: [...seed.sessions, planned], setLogs: [...seed.setLogs, ...sets] });
    const s = mirrorBoard(data, TODAY).sessions[0];
    expect(s.total).toBe(sets.length);
    expect(s.done).toBe(0);
    expect(s.currentId).toBe(s.sets[0].id);
    expect(s.sets[0]).toMatchObject({ exercise: "Bench Press", implement: "Barbell", setNumber: 1, setCount: 3 });
    expect(s.sets[0].target).toMatch(/^5–8 reps/);
    expect(s.sets[0].target).toMatch(/RIR 1$/);
  });
});

describe("targetLine", () => {
  const bench = rows[0];

  it("shows the prescription's range and RIR until the set is logged", () => {
    const planned = set("a", "s", 1, { reps: 8, weightLbs: 135 });
    expect(targetLine(planned, bench)).toBe("5–8 reps · 135 lb · RIR 1");
    expect(targetLine({ ...planned, reps: 6, completed: true }, bench)).toBe("6 reps · 135 lb");
  });

  it("drops the RIR on a warm-up set", () => {
    expect(targetLine(set("a", "s", 1, { reps: 8, weightLbs: 95, isWarmup: true }), bench)).toBe("5–8 reps · 95 lb");
  });

  it("uses the set's own reps when the row has no range, or there is no row", () => {
    const fixed = re(ROUTINE, 9, "bench_press", "barbell", { repMin: 5, repMax: 5 });
    expect(targetLine(set("a", "s", 1, { reps: 5, weightLbs: 185 }), fixed)).toBe("5 reps · 185 lb");
    expect(targetLine(set("a", "s", 1, { reps: 12, weightLbs: 45 }), undefined)).toBe("12 reps · 45 lb");
  });

  it("says dumbbells are per hand and reps per side", () => {
    const rdl = re(ROUTINE, 9, "romanian_deadlift", "dumbbell", { repMin: 10, repMax: 12, targetRir: 3 });
    const dumbbell = set("a", "s", 1, { exerciseId: "romanian_deadlift", modalityId: "dumbbell", reps: 12, weightLbs: 50 });
    expect(targetLine(dumbbell, rdl)).toBe("10–12 reps · 50 lb each · RIR 3");
    const oneSide = set("a", "s", 1, { exerciseId: "woodchopper", modalityId: "band", bandId: "band_blue", bandRole: "resistance", reps: 8, unilateralMode: "single_side" });
    expect(targetLine(oneSide, undefined)).toBe("8 reps/side · blue band");
  });

  it("names a hip band and never gives it pounds", () => {
    const hip = set("a", "s", 1, { exerciseId: "glute_bridge", modalityId: "band", bandId: "hip_band_small", bandRole: "resistance", reps: 15 });
    expect(targetLine(hip, undefined)).toBe("15 reps · small band");
  });

  it("handles bodyweight, with and without added load", () => {
    const pullUp = (o: Partial<SetLog>) => set("a", "s", 1, { exerciseId: "pull_up", modalityId: "bodyweight", reps: 8, ...o });
    expect(targetLine(pullUp({}), undefined)).toBe("8 reps · BW");
    expect(targetLine(pullUp({ addedWeightLbs: 25 }), undefined)).toBe("8 reps · BW+25 lb");
  });

  it("writes a hold in seconds, or minutes past one", () => {
    const hold = (durationSeconds: number) => set("a", "s", 1, { exerciseId: "hollow_hold", modalityId: "bodyweight", durationSeconds });
    expect(targetLine(hold(20), rows[2])).toBe("20 s · BW");
    expect(targetLine(hold(90), rows[2])).toBe("1:30 · BW");
  });

  it("hands a bike piece to the conditioning label", () => {
    const piece = set("a", "s", 1, {
      exerciseId: "echo_bike",
      modalityId: "cardio",
      durationSeconds: 300,
      conditioning: { intervalScheme: null, targetWatts: null, targetRpm: 55, avgWatts: null, maxWatts: null, avgRpm: null, calories: null },
    });
    expect(targetLine(piece, undefined)).toBe(conditioningSetLabel(piece));
    expect(targetLine(piece, undefined)).toMatch(/55 rpm/);
  });

  it("falls back to a dash when nothing is known", () => {
    expect(targetLine(set("a", "s", 1, {}), undefined)).toBe("—");
  });
});
