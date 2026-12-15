import { describe, expect, it } from "vitest";
import { builtCoreName, builtCoreRoutineId, coreMoveOptions, coreRows } from "./core-builder";
import { re } from "./data/routine-builder";
import { seedSnapshot } from "./data/seed-snapshot";
import { buildGymData } from "./gym-data";
import { isTestClientId, MIRROR_DAYS, mirrorBoard, MIRROR_VERSION, targetLine } from "./mirror";
import { addDaysIso } from "./periods";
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
  it("lists sessions still planned, from today back through the last week", () => {
    const weekAgo = addDaysIso(TODAY, -(MIRROR_DAYS - 1));
    const data = build(
      [
        session("s_now", alpha.id),
        // Left open yesterday: the launcher offers to resume it, and resuming keeps the date.
        session("s_resumed", alpha.id, { date: YESTERDAY }),
        session("s_week", beta.id, { date: weekAgo }),
        session("s_older", beta.id, { date: addDaysIso(weekAgo, -1) }),
        session("s_future", beta.id, { date: addDaysIso(TODAY, 1) }),
        session("s_done", beta.id, { status: "completed" }),
        session("s_skip", beta.id, { status: "skipped" }),
      ],
      routineSets("s_now"),
    );
    const board = mirrorBoard(data, TODAY);
    expect(board.v).toBe(MIRROR_VERSION);
    expect(board.date).toBe(TODAY);
    expect(Object.fromEntries(board.sessions.map((s) => [s.id, s.date]))).toEqual({
      s_resumed: YESTERDAY,
      s_now: TODAY,
      s_week: weekAgo,
    });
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
    const rest = (done: readonly string[] = []) =>
      Object.fromEntries(board(done).sets.map((x) => [x.id.replace("s1_", ""), x.restAfter]));
    expect(rest()).toEqual({
      bench1: 180,
      bench2: 180,
      // No rest between partners within a round…
      knee1: null,
      knee2: null,
      // …and the row's rest once each round is done.
      hollow1: 45,
      hollow2: 45,
      // Last in the list, but with work left earlier the iPad still rests.
      calf1: 60,
    });
    // The last unfinished set ends the session: no rest after it.
    const allButCalf = ["bench1", "bench2", "knee1", "hollow1", "knee2", "hollow2"];
    expect(rest(allButCalf).calf1).toBeNull();
  });

  it("judges partner or not by the next unfinished set, as the iPad does", () => {
    // Hollow hold 1 done out of turn: after knee raise 1 the iPad goes to
    // knee raise 2, the same exercise, so the row's rest applies.
    const s = board(["bench1", "bench2", "hollow1"]);
    const knee1 = s.sets.find((x) => x.id === "s1_knee1")!;
    expect(knee1.restAfter).toBe(45);
    expect(s.currentId).toBe("s1_knee1");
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

  it("says each only when more than one dumbbell moves", () => {
    const { session: planned, sets } = plannedSessionFromRoutine(seed, alpha.id, "r_full_b", null, TODAY);
    const loaded = sets.map((x) => (x.modalityId === "dumbbell" ? { ...x, weightLbs: 35 } : x));
    const data = buildGymData({ ...seed, sessions: [...seed.sessions, planned], setLogs: [...seed.setLogs, ...loaded] });
    const target = (name: string) => mirrorBoard(data, TODAY).sessions[0].sets.find((x) => x.exercise === name)!.target;
    expect(target("Goblet Squat")).toMatch(/· 35 lb ·/); // one dumbbell, held at the chest
    expect(target("Romanian Deadlift")).toMatch(/· 35 lb each ·/);
  });

  it("orders, rests and labels an added finisher as the iPad does", () => {
    // Alpha's core build: chop, twist, side plank on Medium.
    const options = coreMoveOptions(seed);
    const move = (id: string, modality = "bodyweight") =>
      options.find((o) => o.exerciseId === id && o.modalityId === modality)!;
    const buildId = builtCoreRoutineId(alpha.id);
    const finisher = coreRows(buildId, [move("woodchopper", "band"), move("russian_twist"), move("side_plank")], "medium");
    const withBuild = buildGymData({
      ...seed,
      routines: [...seed.routines, { id: buildId, name: builtCoreName("medium"), notes: "" }],
      routineExercises: [...seed.routineExercises, ...finisher],
    });
    const { session: planned, sets } = plannedSessionFromRoutine(withBuild, alpha.id, "r_upper_bb", null, TODAY);
    const own = new Set(seed.exercisesByRoutine.get("r_upper_bb")!.map((rx) => rx.exerciseId));
    expect(finisher.some((rx) => own.has(rx.exerciseId))).toBe(false);
    // "Continue your workout?" appends the finisher's sets, grouped by exercise.
    const added = finisher.flatMap((rx) =>
      Array.from({ length: rx.sets }, (_, i) =>
        set(`fin_${rx.exerciseId}_${i + 1}`, planned.id, 0, {
          exerciseId: rx.exerciseId,
          modalityId: rx.modalityId,
          unilateralMode: rx.unilateralMode,
          bandId: rx.modalityId === "band" ? "band_blue" : null,
          bandRole: rx.bandRole,
          reps: rx.repMax,
          durationSeconds: rx.durationSeconds,
          setNumber: i + 1,
        }),
      ),
    );
    const all = [...sets, ...added].map((x, i) => ({ ...x, position: i + 1 }));
    const data = buildGymData({ ...withBuild, sessions: [...seed.sessions, planned], setLogs: [...seed.setLogs, ...all] });
    const tail = mirrorBoard(data, TODAY).sessions[0].sets.slice(sets.length);

    const [chop, twist, plank] = finisher.map((rx) => seed.exerciseById.get(rx.exerciseId)!.name);
    expect(tail.map((x) => x.exercise)).toEqual([chop, twist, plank, chop, twist, plank, chop, twist, plank]);
    // No rest between the circuit's moves; the row's 45 s after each round.
    expect(tail.map((x) => x.restAfter)).toEqual([null, null, 45, null, null, 45, null, null, 45]);
    expect(tail[0].note).toBe(finisher[0].notes);
    expect(tail[1].target).toBe("12 reps · BW");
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

  it("shows a warm-up set's own reps, with no RIR", () => {
    expect(targetLine(set("a", "s", 1, { reps: 10, weightLbs: 95, isWarmup: true }), bench)).toBe("10 reps · 95 lb");
  });

  it("uses the set's own reps when the row has no range, or there is no row", () => {
    const fixed = re(ROUTINE, 9, "bench_press", "barbell", { repMin: 5, repMax: 5 });
    expect(targetLine(set("a", "s", 1, { reps: 5, weightLbs: 185 }), fixed)).toBe("5 reps · 185 lb");
    expect(targetLine(set("a", "s", 1, { reps: 12, weightLbs: 45 }), undefined)).toBe("12 reps · 45 lb");
  });

  it("says dumbbells are per hand and reps per side", () => {
    const rdl = re(ROUTINE, 9, "romanian_deadlift", "dumbbell", { repMin: 10, repMax: 12, targetRir: 3 });
    const dumbbell = set("a", "s", 1, { exerciseId: "romanian_deadlift", modalityId: "dumbbell", reps: 12, weightLbs: 50 });
    expect(targetLine(dumbbell, rdl, 2)).toBe("10–12 reps · 50 lb each · RIR 3");
    expect(targetLine(dumbbell, rdl, 1)).toBe("10–12 reps · 50 lb · RIR 3");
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
