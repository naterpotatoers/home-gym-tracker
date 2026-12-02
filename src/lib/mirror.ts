import { modalityById } from "./data/modalities";
import type { GymData } from "./gym-data";
import { mmss } from "./periods";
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
 * What the wall mirror reads (GET /api/v1/mirror): today's running sessions,
 * display-ready, so the device that draws them needs none of this app's
 * label or ordering rules. Pure and synchronous like queries.ts.
 *
 * The database doesn't hold which set is current or when a rest started —
 * both live in the iPad's browser (useSessionFlow). So `currentId` is the
 * first unfinished set in performance order, which matches the iPad until
 * someone skips or jumps ahead, and the reader starts its own rest clock
 * when it sees a set turn completed, `restAfter` seconds long.
 *
 * `v` is the contract version: bump it on any change a reader could trip on.
 */

export const MIRROR_VERSION = 1;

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
  /** The exercise's coaching cues, at most three. */
  cues: string[];
  /** The routine row's own note; empty for a set with no prescription. */
  note: string;
  completed: boolean;
  /** Seconds of rest to start when this set is logged. Null between superset
   *  partners (the partner is the rest) and after the last set. */
  restAfter: number | null;
};

export type MirrorSession = {
  id: string;
  clientId: string;
  /** First name. */
  name: string;
  /** The person's card colour (a CLIENT_COLORS preset hex), or null. */
  color: string | null;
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
 *  loader (db/mirror-source.ts) fetches. A full GymData satisfies it. */
export type MirrorSource = Pick<
  GymData,
  "sessions" | "setsBySession" | "clientById" | "routineById" | "exercisesByRoutine" | "exerciseById"
>;

/** The e2e suite's throwaway people (e2e/support/world.ts). They train in
 *  the live database on every CI run and must never show on the wall. */
export function isTestClientId(clientId: string): boolean {
  return clientId.startsWith("e2e_");
}

/** Sessions still `planned` and dated `today`. An abandoned session from an
 *  earlier day stays planned forever, hence the date. */
export function mirrorBoard(
  data: MirrorSource,
  today: string,
  { includeTest = false }: { includeTest?: boolean } = {},
): MirrorBoard {
  const sessions = data.sessions
    .filter((s) => s.status === "planned" && s.date === today)
    .filter((s) => includeTest || !isTestClientId(s.clientId))
    .map((s) => mirrorSession(data, s))
    // A stable order, so rows on the wall never swap places between polls.
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return { v: MIRROR_VERSION, date: today, sessions };
}

function mirrorSession(data: MirrorSource, session: Session): MirrorSession {
  const sets = data.setsBySession.get(session.id) ?? [];
  const prescriptions = session.routineId ? (data.exercisesByRoutine.get(session.routineId) ?? []) : [];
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
    routine: data.routineById.get(session.routineId ?? "")?.name ?? "Session",
    done: completedCount(sets),
    total: sets.length,
    currentId: ordered.find((s) => !s.completed)?.id ?? null,
    sets: ordered.map((set, i) => {
      const next = ordered[i + 1];
      const rx = prescriptionFor(prescriptions, set);
      const exercise = data.exerciseById.get(set.exerciseId);
      return {
        id: set.id,
        exercise: exercise?.name ?? set.exerciseId,
        implement: implementName(set.modalityId),
        setNumber: set.setNumber,
        setCount: blockSize.get(set.id) ?? 1,
        warmup: set.isWarmup,
        target: targetLine(set, rx),
        cues: [...(exercise?.cues ?? [])],
        note: rx?.notes ?? "",
        completed: set.completed,
        restAfter: next ? restAfterLog(set, next, prescriptions, groups) : null,
      };
    }),
  };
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
 * and the record afterwards, so an unlogged set shows the prescription's
 * rep range and RIR, a logged one what was entered. Loads follow loadLabel:
 * hip bands by name and never in pounds, dumbbells per hand.
 */
export function targetLine(set: SetLog, rx: RoutineExercise | undefined): string {
  if (set.modalityId === "cardio") return conditioningSetLabel(set);

  const side = set.unilateralMode !== "bilateral" ? "/side" : "";
  let amount: string | null = null;
  if (set.durationSeconds !== null) {
    amount = `${holdLabel(set.durationSeconds)}${side}`;
  } else if (set.distanceFeet !== null) {
    amount = `${set.distanceFeet} ft`;
  } else {
    const range =
      !set.completed && rx && rx.repMin !== null && rx.repMax !== null && rx.repMin !== rx.repMax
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
      : set.modalityId === "dumbbell"
        ? `${entered} each`
        : set.modalityId === "ankle_weight"
          ? `${entered} per ankle`
          : entered;

  const rir =
    !set.completed && !set.isWarmup && rx && rx.targetRir !== null ? `RIR ${rx.targetRir}` : null;

  return [amount, load, rir].filter(Boolean).join(" · ") || "—";
}
