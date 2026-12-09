import {
  conditioningOf,
  effortLabel,
  EMPTY_TARGET,
  pieceLabel,
  pieceShape,
  readoutLabel,
  rollForward,
  targetLabel,
  targetOf,
  targetResult,
  type TargetResult,
} from "./conditioning";
import { setDate, type GymData } from "./gym-data";
import type { ChartPoint } from "./meters";
import { workingSets } from "./modality";
import { shortDayLabel, utcDay } from "./periods";
import type { ClientId, ConditioningLog, ConditioningTarget, ExerciseId, SetLog } from "./types";

/**
 * What a person has ridden before, read from the snapshot: their past pieces
 * and warm-ups, the target their next piece starts from, the ride to compare
 * the current one with, and the Cardio tab's series. Pure and synchronous
 * over GymData; the piece's own rules live in conditioning.ts.
 */

/** A person's completed pieces of one conditioning exercise, newest first.
 *  A piece LOGged with nothing typed and no target has `conditioning: null`
 *  (the mapper stores an all-empty record as null) — it was still ridden, so
 *  it still counts; readers go through `conditioningOf`. */
function pieces(data: GymData, clientId: ClientId, exerciseId: ExerciseId): SetLog[] {
  const date = (set: SetLog) => setDate(data, set);
  return workingSets(data, clientId, exerciseId)
    .sort((a, b) => date(b).localeCompare(date(a)) || b.position - a.position);
}

/** A person's completed bike WARM-UPS of one exercise, newest first. Kept
 *  apart from pieces(): warm-up and finisher targets never feed each other. */
export function warmupPieces(data: GymData, clientId: ClientId, exerciseId: ExerciseId): SetLog[] {
  const date = (set: SetLog) => setDate(data, set);
  return data.setLogs
    .filter(
      (set) =>
        set.isWarmup &&
        set.completed &&
        set.exerciseId === exerciseId &&
        data.sessionById.get(set.sessionId)?.clientId === clientId,
    )
    .sort((a, b) => date(b).localeCompare(date(a)) || b.position - a.position);
}

/** The dates of every bike piece a person has logged (any conditioning
 *  exercise, warm-ups excluded), newest first — one per piece. */
export function conditioningPieceDates(data: GymData, clientId: ClientId): string[] {
  return data.exercises
    .filter((e) => e.pattern === "conditioning")
    .flatMap((e) => pieces(data, clientId, e.id))
    .map((set) => setDate(data, set))
    .sort((a, b) => b.localeCompare(a));
}

const hasTarget = (t: ConditioningTarget) => t.targetWatts !== null || t.targetRpm !== null;

/**
 * The target for this person's next piece. With a routine row (`rx`), only
 * pieces of the same interval scheme count and the row supplies the scheme;
 * without one (added mid-session), their last piece of any scheme does and
 * its scheme comes along.
 *
 * Their own last target wins over the row's (that's where Nate's per-person
 * tweak lives); with no history the row's target is the start. Met (or
 * beaten) twice in a row at the current target → bumped once — the bumped
 * target then needs two more before the next.
 */
export function conditioningTarget(
  data: GymData,
  clientId: ClientId,
  exerciseId: ExerciseId,
  rx?: ConditioningTarget | null,
): ConditioningTarget {
  const scheme = rx === undefined ? undefined : (rx?.intervalScheme ?? null);
  const history = pieces(data, clientId, exerciseId)
    .map(conditioningOf)
    .filter((log) => hasTarget(log) && (scheme === undefined || log.intervalScheme === scheme));

  const last = history[0];
  if (!last) return rx ? targetOf(rx) : EMPTY_TARGET;
  const base = { ...targetOf(last), intervalScheme: scheme === undefined ? last.intervalScheme : scheme };
  return rollForward(history, base);
}

/** One past ride, as plain data for the live card's "Last" line. */
export type BikePast = {
  sessionId: string;
  setNumber: number;
  /** pieceShape — only like-for-like rides are compared. */
  shape: string;
  warmup: boolean;
  date: string;
  avgWatts: number;
  effort: number | null;
};

/** Every completed bike piece of this person that has an average, warm-ups
 *  included (flagged), newest first — the session being run left out. */
export function bikePast(data: GymData, clientId: ClientId, excludeSessionId?: string): BikePast[] {
  const date = (set: SetLog) => setDate(data, set);
  return data.setLogs
    .filter(
      (set) =>
        set.completed &&
        set.sessionId !== excludeSessionId &&
        set.conditioning !== null &&
        set.conditioning.avgWatts !== null &&
        data.sessionById.get(set.sessionId)?.clientId === clientId,
    )
    .sort((a, b) => date(b).localeCompare(date(a)) || b.position - a.position)
    .map((set) => ({
      sessionId: set.sessionId,
      setNumber: set.setNumber,
      shape: pieceShape(set),
      warmup: set.isWarmup,
      date: date(set),
      avgWatts: set.conditioning!.avgWatts!,
      effort: set.conditioning!.effort ?? null,
    }));
}

/** The ride to compare this piece with: the newest session that has a piece
 *  of the same shape and kind (warm-up vs not) — and within it the piece
 *  with the same number, so piece 4 of 5 is held against last time's piece
 *  4, not its tired piece 5. `history` newest first (bikePast). */
export function lastComparable(
  history: readonly BikePast[],
  set: Pick<SetLog, "conditioning" | "durationSeconds" | "isWarmup" | "setNumber">,
): BikePast | null {
  const shape = pieceShape(set);
  const alike = history.filter((p) => p.shape === shape && p.warmup === set.isWarmup);
  const newest = alike[0];
  if (!newest) return null;
  return alike.find((p) => p.sessionId === newest.sessionId && p.setNumber === set.setNumber) ?? newest;
}

/** "Last · Nov 23 · 169 W avg · effort 8". */
export function lastRideLabel(last: BikePast, todayIso?: string): string {
  return [`Last · ${shortDayLabel(last.date, todayIso)}`, `${last.avgWatts} W avg`, effortLabel(last)]
    .filter((p) => p !== null)
    .join(" · ");
}

/** "+12 W vs Nov 23", "−8 W vs Nov 23", "same as Nov 23" — the sign and the
 *  words carry it; never color alone. */
export function vsLastLabel(avgWatts: number, last: BikePast, todayIso?: string): string {
  const delta = avgWatts - last.avgWatts;
  const day = shortDayLabel(last.date, todayIso);
  if (delta === 0) return `same as ${day}`;
  return `${delta > 0 ? "+" : "−"}${Math.abs(delta)} W vs ${day}`;
}

export type ConditioningPiece = {
  setId: string;
  date: string;
  piece: string;
  target: string | null;
  readout: string | null;
  result: TargetResult | null;
  effort: number | null;
};

export type ConditioningSummary = {
  /** Unique per section — an exercise's pieces and its warm-ups are two. */
  key: string;
  exerciseId: ExerciseId;
  name: string;
  /** Best average watts per day, oldest first — the Progress chart. */
  points: ChartPoint[];
  /** Newest first. */
  recent: ConditioningPiece[];
  /** "+18 W avg at effort 5 vs Oct 26" — warm-ups only, null until there's a
   *  fair comparison (warmupFitnessLine). */
  fitness: string | null;
};

/** Best average watts per day, oldest first, with the piece in the tooltip. */
function bestPerDay(data: GymData, sets: readonly SetLog[]): ChartPoint[] {
  const date = (set: SetLog) => setDate(data, set);
  const bestByDate = new Map<string, SetLog>();
  for (const set of sets) {
    const watts = conditioningOf(set).avgWatts;
    const best = bestByDate.get(date(set));
    if (watts !== null && (!best || watts > conditioningOf(best).avgWatts!)) {
      bestByDate.set(date(set), set);
    }
  }
  return [...bestByDate]
    .map(([d, set]): ChartPoint => ({
      date: d,
      y: conditioningOf(set).avgWatts!,
      sessionId: set.sessionId,
      detail: [
        d,
        pieceLabel(conditioningOf(set).intervalScheme, set.durationSeconds),
        readoutLabel(conditioningOf(set), set.distanceFeet),
        effortLabel(conditioningOf(set)),
      ]
        .filter((p) => p !== null)
        .join(" · "),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function recentPieces(data: GymData, sets: readonly SetLog[]): ConditioningPiece[] {
  return sets.map((set): ConditioningPiece => {
    const log = conditioningOf(set);
    return {
      setId: set.id,
      date: setDate(data, set),
      piece: pieceLabel(log.intervalScheme, set.durationSeconds),
      target: targetLabel(log),
      readout: readoutLabel(log, set.distanceFeet),
      result: targetResult(log),
      effort: log.effort ?? null,
    };
  });
}

/** One person's conditioning, per exercise, for the Progress tab (finisher
 *  pieces; warm-ups are their own series — warmupSummary). */
export function conditioningSummaries(
  data: GymData,
  clientId: ClientId,
  recentLimit = 5,
): ConditioningSummary[] {
  return data.exercises
    .filter((e) => e.pattern === "conditioning")
    .flatMap((exercise) => {
      const all = pieces(data, clientId, exercise.id);
      if (all.length === 0) return [];
      return [
        {
          key: exercise.id,
          exerciseId: exercise.id,
          name: exercise.name,
          points: bestPerDay(data, all),
          recent: recentPieces(data, all.slice(0, recentLimit)),
          fitness: null,
        },
      ];
    });
}

/**
 * A person's bike warm-ups as their own Progress series. Only like-for-like
 * pieces are charted — the shape (scheme, or a steady piece's length) of the
 * newest warm-up — so switching from 5:00 steady to 20/10 doesn't read as a
 * jump in fitness. The recent list shows every shape. Null with none logged.
 */
export function warmupSummary(
  data: GymData,
  clientId: ClientId,
  exerciseId: ExerciseId,
  recentLimit = 5,
): ConditioningSummary | null {
  const all = warmupPieces(data, clientId, exerciseId);
  if (all.length === 0) return null;
  const shape = pieceShape(all[0]);
  const same = all.filter((set) => pieceShape(set) === shape);
  const date = (set: SetLog) => setDate(data, set);
  return {
    key: `${exerciseId}:warmup`,
    exerciseId,
    name: `Warm-up · ${pieceLabel(all[0].conditioning?.intervalScheme ?? null, all[0].durationSeconds)}`,
    points: bestPerDay(data, same),
    recent: recentPieces(data, all.slice(0, recentLimit)),
    fitness: warmupFitnessLine(same.map((set) => ({ date: date(set), log: conditioningOf(set) }))),
  };
}

/** How far back a fair fitness comparison looks: long enough for real
 *  adaptation, short enough that it's still "lately". */
const FITNESS_MIN_DAYS = 21;
const FITNESS_MAX_DAYS = 42;

/**
 * "+18 W avg at effort 5 vs Oct 26": the newest same-shape piece with watts
 * and an effort, against the newest one 3–6 weeks older at the SAME effort.
 * More watts for the same felt effort is the honest "getting fitter" signal
 * for an easy warm-up (targets alone just measure how hard you pushed).
 * `pieces` newest first, all one shape. Null without a fair pair.
 */
export function warmupFitnessLine(pieces: readonly { date: string; log: ConditioningLog }[]): string | null {
  const rated = pieces.filter((p) => p.log.avgWatts !== null && p.log.effort != null);
  const latest = rated[0];
  if (!latest) return null;
  const then = rated.find((p) => {
    const days = utcDay(latest.date) - utcDay(p.date);
    return p.log.effort === latest.log.effort && days >= FITNESS_MIN_DAYS && days <= FITNESS_MAX_DAYS;
  });
  if (!then) return null;
  const delta = latest.log.avgWatts! - then.log.avgWatts!;
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
  return `${sign}${Math.abs(delta)} W avg at effort ${latest.log.effort} vs ${shortDayLabel(then.date)}`;
}
