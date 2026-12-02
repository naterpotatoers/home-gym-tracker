import { isFinisherRoutine } from "./built-in-routines";
import { containsRoutine, isConditioningRoutine } from "./care";
import { modalityById } from "./data/modalities";
import { variantKey } from "./exercise-catalog";
import type { GymData } from "./gym-data";
import { implementsPerRep } from "./modality";
import { addDaysIso, mmss } from "./periods";
import {
  completedCount,
  conditioningSetLabel,
  loadLabel,
  performOrder,
  prescriptionFor,
  restAfterLog,
  supersetGroups,
} from "./session-labels";
import { toBlocks } from "./set-blocks";
import type { ModalityId, RoutineExercise, Session, SetLog } from "./types";

/**
 * What the wall mirror reads (GET /api/v1/mirror): the running sessions,
 * display-ready, so the device that draws them needs none of this app's
 * label or ordering rules. Pure and synchronous like queries.ts.
 *
 * The database doesn't hold which set is current, when a rest started, or
 * which finishers were added; all three live on the iPad (useSessionFlow,
 * useFinisherAddOns). So `currentId` is the first unfinished set in
 * performance order, which matches the iPad until someone skips or jumps
 * ahead; added finishers are recognised from the sets, as finisherOptions
 * does; and the reader starts its own rest clock when it sees a set turn
 * completed, `restAfter` seconds long.
 *
 * `v` is the contract version: bump it on any change a reader could trip on.
 */

export const MIRROR_VERSION = 1;

/** How far back a running session can date from and still be listed. The
 *  launcher offers Resume for a planned session of any day and resuming
 *  keeps its date, so "today only" would hide a resumed session; an
 *  abandoned one stays `planned` forever, so there is a limit. */
export const MIRROR_DAYS = 7;

export type MirrorSet = {
  id: string;
  /** "Bench Press" */
  exercise: string;
  /** "Barbell", "Dumbbell", … — empty for bodyweight and the bike, where the
   *  exercise name already says it. */
  implement: string;
  /** Set n of `setCount` within its exercise block, as the iPad numbers it. */
  setNumber: number;
  setCount: number;
  warmup: boolean;
  /** Before LOG, the plan: "8–12 reps · 135 lb · RIR 2". After, what was
   *  done: "10 reps · 135 lb". */
  target: string;
  /** The exercise's coaching cues (the catalog allows three). */
  cues: string[];
  /** The routine row's own note; empty for a set with no prescription. */
  note: string;
  completed: boolean;
  /** Seconds of rest the iPad starts when this set is logged, judged from
   *  the sets still unfinished now. Null between superset partners (the
   *  partner is the rest) and when it is the last unfinished set. */
  restAfter: number | null;
};

export type MirrorSession = {
  id: string;
  clientId: string;
  /** First name. */
  name: string;
  /** The person's card colour (a CLIENT_COLORS preset hex), or null. */
  color: string | null;
  /** The day the session was started, yyyy-mm-dd: today, or an earlier day
   *  for a session left open and resumed. */
  date: string;
  routine: string;
  done: number;
  total: number;
  /** First unfinished set in performance order; null when all are done. */
  currentId: string | null;
  /** Every set, in performance order (superset partners interleaved). */
  sets: MirrorSet[];
};

export type MirrorBoard = {
  v: typeof MIRROR_VERSION;
  /** The gym-zone day the board is for, yyyy-mm-dd. */
  date: string;
  sessions: MirrorSession[];
};

/** The slice of the snapshot the board is built from — what the narrow
 *  loader (db/mirror-source.ts) fetches. A full GymData satisfies it. The
 *  catalog fields make it an ExerciseCatalog (implementsPerRep reads
 *  `exerciseModalities`; the loader leaves `exerciseMuscleScores` empty). */
export type MirrorSource = Pick<
  GymData,
  | "sessions"
  | "setsBySession"
  | "clientById"
  | "routineById"
  | "exercisesByRoutine"
  | "exerciseById"
  | "exercises"
  | "exerciseMuscleScores"
  | "exerciseModalities"
>;

/** The e2e suite's throwaway people (e2e/support/world.ts). They train in
 *  the live database on every CI run and must never show on the wall. */
export function isTestClientId(clientId: string): boolean {
  return clientId.startsWith("e2e_");
}

/** The first day a listed session can date from, for a board on `today`. */
export function mirrorSince(today: string): string {
  return addDaysIso(today, -(MIRROR_DAYS - 1));
}

/** Sessions still `planned`, dated today or up to MIRROR_DAYS - 1 days
 *  before. Which of them anyone is actually doing is the reader's call: it
 *  sees which ones change. */
export function mirrorBoard(
  data: MirrorSource,
  today: string,
  { includeTest = false }: { includeTest?: boolean } = {},
): MirrorBoard {
  const since = mirrorSince(today);
  const sessions = data.sessions
    .filter((s) => s.status === "planned" && s.date >= since && s.date <= today)
    .filter((s) => includeTest || !isTestClientId(s.clientId))
    .map((s) => mirrorSession(data, s))
    // A stable order, so rows on the wall never swap places between polls.
    .sort((a, b) => a.name.localeCompare(b.name) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { v: MIRROR_VERSION, date: today, sessions };
}

/**
 * The finishers added to a session on the iPad ("Continue your workout?"),
 * as the prescriptions useFinisherAddOns appends: superset labels
 * namespaced per routine so a finisher's "A" never pairs with the
 * routine's "A". The list itself lives in the browser; the sets are what
 * reach the database. A finisher counts as added when every exercise of it
 * is in the session (finisherOptions' test for not offering it again) and
 * at least one is not in the session's own routine. Like that test, it
 * cannot tell apart two finishers made of the same exercises (two bike
 * pieces, say): both count, and the first one's rows win.
 */
function addedFinishers(
  data: MirrorSource,
  session: Session,
  own: readonly RoutineExercise[],
  sets: readonly SetLog[],
): RoutineExercise[] {
  const ownRoutine = session.routineId ? data.routineById.get(session.routineId) : undefined;
  // A care or core session is offered no finishers (finisherOptions).
  if (ownRoutine && isFinisherRoutine(ownRoutine)) return [];
  const inSession = new Set(
    sets.filter((s) => !s.isWarmup).map((s) => variantKey(s.exerciseId, s.modalityId)),
  );
  const ownKeys = new Set(own.map((rx) => variantKey(rx.exerciseId, rx.modalityId)));
  const added: RoutineExercise[] = [];
  for (const routine of data.routineById.values()) {
    if (routine.id === session.routineId) continue;
    if (!containsRoutine(data, inSession, routine.id)) continue;
    if (!isFinisherRoutine(routine) && !isConditioningRoutine(data, routine.id)) continue;
    const rows = data.exercisesByRoutine.get(routine.id) ?? [];
    if (rows.every((rx) => ownKeys.has(variantKey(rx.exerciseId, rx.modalityId)))) continue;
    added.push(
      ...rows.map((rx) => ({
        ...rx,
        supersetGroup: rx.supersetGroup ? `${routine.id}:${rx.supersetGroup}` : null,
      })),
    );
  }
  return added;
}

function mirrorSession(data: MirrorSource, session: Session): MirrorSession {
  const sets = data.setsBySession.get(session.id) ?? [];
  const own = session.routineId ? (data.exercisesByRoutine.get(session.routineId) ?? []) : [];
  const prescriptions = [...own, ...addedFinishers(data, session, own, sets)];
  const groups = supersetGroups(prescriptions);
  const ordered = performOrder(sets, groups);
  const blockSize = new Map<string, number>();
  for (const block of toBlocks(sets)) {
    for (const set of block.sets) blockSize.set(set.id, block.sets.length);
  }
  const client = data.clientById.get(session.clientId);
  return {
    id: session.id,
    clientId: session.clientId,
    name: client?.firstName ?? session.clientId,
    color: client?.color ?? null,
    date: session.date,
    routine: data.routineById.get(session.routineId ?? "")?.name ?? "Session",
    done: completedCount(sets),
    total: sets.length,
    currentId: ordered.find((s) => !s.completed)?.id ?? null,
    sets: ordered.map((set, i) => {
      const rx = prescriptionFor(prescriptions, set);
      const exercise = data.exerciseById.get(set.exerciseId);
      return {
        id: set.id,
        exercise: exercise?.name ?? set.exerciseId,
        implement: implementName(set.modalityId),
        setNumber: set.setNumber,
        setCount: blockSize.get(set.id) ?? 1,
        warmup: set.isWarmup,
        target: targetLine(set, rx, implementsPerRep(data, set)),
        cues: [...(exercise?.cues ?? [])],
        note: rx?.notes ?? "",
        completed: set.completed,
        restAfter: restAfterSet(ordered, i, prescriptions, groups),
      };
    }),
  };
}

/**
 * The rest the iPad starts when `ordered[i]` is logged (useSessionFlow's
 * logCurrent): it looks at the next unfinished set after it — a set already
 * done is passed over — and asks restAfterLog. With nothing unfinished
 * after it the iPad still rests if work remains earlier; with nothing
 * unfinished anywhere else the session is done, and the mirror shows no
 * rest. Sets skipped on the iPad can't be seen here; they count as next.
 */
function restAfterSet(
  ordered: readonly SetLog[],
  i: number,
  prescriptions: readonly RoutineExercise[],
  groups: ReadonlyMap<string, string>,
): number | null {
  const set = ordered[i];
  const next = ordered.slice(i + 1).find((s) => !s.completed);
  if (next) return restAfterLog(set, next, prescriptions, groups);
  const workLeft = ordered.some((s, j) => j !== i && !s.completed);
  return workLeft ? restAfterLog(set, undefined, prescriptions, groups) : null;
}

function implementName(modalityId: ModalityId): string {
  if (modalityId === "bodyweight" || modalityId === "cardio") return "";
  return modalityById.get(modalityId)?.name ?? "";
}

/** "45 s" under a minute, "1:30" from there — a hold read from across the
 *  room. */
function holdLabel(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : mmss(seconds);
}

/**
 * One set as a line for the wall. The set row is the plan until it is
 * logged (reps prefilled from the prescription, the load from last time)
 * and the record afterwards, so an unlogged working set shows the
 * prescription's rep range and RIR, a logged or warm-up set what the row
 * holds. Loads follow loadLabel and describeSet: hip bands by name and
 * never in pounds; a dumbbell load is per hand, "each" only when more than
 * one dumbbell moves (`perRep`, from implementsPerRep).
 */
export function targetLine(set: SetLog, rx: RoutineExercise | undefined, perRep = 1): string {
  if (set.modalityId === "cardio") return conditioningSetLabel(set);

  const planned = !set.completed && !set.isWarmup && rx !== undefined;
  const side = set.unilateralMode !== "bilateral" ? "/side" : "";
  let amount: string | null = null;
  if (set.durationSeconds !== null) {
    amount = `${holdLabel(set.durationSeconds)}${side}`;
  } else if (set.distanceFeet !== null) {
    amount = `${set.distanceFeet} ft`;
  } else {
    const range =
      planned && rx.repMin !== null && rx.repMax !== null && rx.repMin !== rx.repMax
        ? `${rx.repMin}–${rx.repMax}`
        : set.reps !== null
          ? String(set.reps)
          : null;
    if (range !== null) amount = `${range} reps${side}`;
  }

  const entered = loadLabel(set, { verbose: true });
  const load =
    entered === null
      ? null
      : set.modalityId === "dumbbell" && perRep > 1
        ? `${entered} each`
        : set.modalityId === "ankle_weight"
          ? `${entered} per ankle`
          : entered;

  const rir = planned && rx.targetRir !== null ? `RIR ${rx.targetRir}` : null;

  return [amount, load, rir].filter(Boolean).join(" · ") || "—";
}
