import { mmss } from "./periods";
import type { ConditioningLog, ConditioningTarget, RoutineExercise, SetLog } from "./types";

/**
 * Conditioning pieces (Echo Bike): one SetLog per piece, carrying the
 * person's target (watts and/or RPM) and what the console read after STOP.
 * Kept out of every strength number: no pounds, no e1RM, no muscle scores
 * (see isStrengthPattern). This module is the piece itself — schemes, labels,
 * targets and how one steps up; what a person has ridden before (history,
 * next target, Progress series) is conditioning-history.ts.
 *
 * Targets are per person. A routine row holds the default; after someone's
 * first piece their own last target rolls forward (Nate tweaks it on their
 * card). A STEADY target nudges up once they've met it twice in a row; an
 * interval target (watts in the work bouts) can't be checked against the
 * console's whole-ride average, so it only ever changes by hand.
 */

export type IntervalScheme = { rounds: number; workSeconds: number; restSeconds: number };

const SCHEME = /^(\d{1,2})x(\d{1,3})\/(\d{1,3})$/;

/** "8x20/10" → 8 rounds of 20 s work / 10 s rest. Null for anything else. */
export function parseIntervalScheme(text: string | null): IntervalScheme | null {
  const m = text ? SCHEME.exec(text) : null;
  if (!m) return null;
  const [rounds, workSeconds, restSeconds] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return rounds >= 1 && workSeconds >= 1 ? { rounds, workSeconds, restSeconds } : null;
}

export function formatIntervalScheme(s: IntervalScheme): string {
  return `${s.rounds}x${s.workSeconds}/${s.restSeconds}`;
}

/** The whole piece, rests included — the console's 20/10 ×8 is 4:00. */
export function schemeSeconds(s: IntervalScheme): number {
  return s.rounds * (s.workSeconds + s.restSeconds);
}

/** The longest an interval piece may be to save (validate.ts) — far past any
 *  real ride, well inside the day a single set's duration may hold. */
export const MAX_PIECE_SECONDS = 4 * 3600;

/** `s` with its rounds cut back until the piece fits MAX_PIECE_SECONDS — the
 *  picker's steppers can otherwise reach a scheme the save would refuse. */
export function fitScheme(s: IntervalScheme): IntervalScheme {
  const most = Math.max(1, Math.floor(MAX_PIECE_SECONDS / (s.workSeconds + s.restSeconds)));
  return s.rounds > most ? { ...s, rounds: most } : s;
}

/** The Echo console's preset buttons (INT 20/10, INT 10/20 — 8 rounds each). */
export const CONSOLE_PRESETS = [
  { scheme: "8x20/10", label: "20/10 ×8" },
  { scheme: "8x10/20", label: "10/20 ×8" },
] as const;

/** A steady piece with no duration set — the console's manual mode, 5 min. */
export const DEFAULT_STEADY_SECONDS = 300;

/** A first-ever bike warm-up: the console's INT 20/10 button (4:00), which is
 *  what the household actually rides. After that, each person's last
 *  warm-up rolls forward (warmupPlan in warmup.ts). */
export const DEFAULT_WARMUP_SCHEME = "8x20/10";

export const EMPTY_TARGET: ConditioningTarget = {
  intervalScheme: null,
  targetWatts: null,
  targetRpm: null,
};

export const EMPTY_CONDITIONING: ConditioningLog = {
  ...EMPTY_TARGET,
  avgWatts: null,
  maxWatts: null,
  avgRpm: null,
  calories: null,
};

/** A set's conditioning fields, empty ones included. */
export function conditioningOf(set: Pick<SetLog, "conditioning">): ConditioningLog {
  return set.conditioning ?? EMPTY_CONDITIONING;
}

/** Just the target half — what a new piece is planned with. */
export function targetOf(t: ConditioningTarget): ConditioningTarget {
  return { intervalScheme: t.intervalScheme, targetWatts: t.targetWatts, targetRpm: t.targetRpm };
}

/** A piece's length: the scheme's total, else the row's duration, else 5:00. */
export function pieceSeconds(rx: Pick<RoutineExercise, "conditioning" | "durationSeconds">): number {
  const scheme = parseIntervalScheme(rx.conditioning?.intervalScheme ?? null);
  return scheme ? schemeSeconds(scheme) : (rx.durationSeconds ?? DEFAULT_STEADY_SECONDS);
}

/** "8 × 20/10" or "5:00 steady". */
export function pieceLabel(intervalScheme: string | null, durationSeconds: number | null): string {
  const scheme = parseIntervalScheme(intervalScheme);
  if (scheme) return `${scheme.rounds} × ${scheme.workSeconds}/${scheme.restSeconds}`;
  return durationSeconds !== null ? `${mmss(durationSeconds)} steady` : "steady";
}

/** "200 W", "55 rpm", "200 W · 70 rpm" — null with no target. */
export function targetLabel(t: ConditioningTarget): string | null {
  const parts = [
    t.targetWatts !== null ? `${t.targetWatts} W` : null,
    t.targetRpm !== null ? `${t.targetRpm} rpm` : null,
  ].filter((p) => p !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** "182 W avg (410 max) · 64 rpm · 0.90 mi · 38 cal" — what was entered, in
 *  the console's reading order. */
export function readoutLabel(log: ConditioningLog, distanceFeet: number | null): string | null {
  const watts =
    log.avgWatts !== null
      ? `${log.avgWatts} W avg${log.maxWatts !== null ? ` (${log.maxWatts} max)` : ""}`
      : log.maxWatts !== null
        ? `${log.maxWatts} W max`
        : null;
  const parts = [
    watts,
    log.avgRpm !== null ? `${log.avgRpm} rpm` : null,
    distanceFeet !== null ? `${feetToMiles(distanceFeet).toFixed(2)} mi` : null,
    log.calories !== null ? `${log.calories} cal` : null,
  ].filter((p) => p !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
}

const FEET_PER_MILE = 5280;

export function feetToMiles(feet: number): number {
  return feet / FEET_PER_MILE;
}

export function milesToFeet(miles: number): number {
  return Math.round(miles * FEET_PER_MILE);
}

/** How a logged STEADY piece compared with its target. `well_above` (>15%
 *  over) is the "are they pushing too hard?" flag. Null when nothing is
 *  comparable — and always for an interval piece: its target is the watts
 *  (or RPM) to hold in the work bouts, while the console's average runs
 *  through the rests too, so 250 W bouts read ~170 W. Interval pieces are
 *  compared with the person's last ride of the same shape instead
 *  (lastComparable / vsLastLabel). */
export type TargetResult = "met" | "below" | "well_above";

const WELL_ABOVE = 1.15;

export function targetResult(log: ConditioningLog): TargetResult | null {
  if (parseIntervalScheme(log.intervalScheme)) return null;
  const pairs = [
    [log.avgWatts, log.targetWatts],
    [log.avgRpm, log.targetRpm],
  ].filter((p): p is [number, number] => p[0] !== null && p[1] !== null);
  if (pairs.length === 0) return null;
  if (pairs.some(([avg, target]) => avg > target * WELL_ABOVE)) return "well_above";
  return pairs.every(([avg, target]) => avg >= target) ? "met" : "below";
}

export const TARGET_RESULT_LABELS: Record<TargetResult, string> = {
  met: "hit target",
  below: "below target",
  well_above: "well above target",
};

/** What makes two pieces comparable: the interval scheme, or a steady
 *  piece's length ("steady:300"). */
export function pieceShape(set: Pick<SetLog, "conditioning" | "durationSeconds">): string {
  return set.conditioning?.intervalScheme ?? `steady:${set.durationSeconds ?? DEFAULT_STEADY_SECONDS}`;
}

const sameTarget = (a: ConditioningTarget, b: ConditioningTarget) =>
  a.intervalScheme === b.intervalScheme && a.targetWatts === b.targetWatts && a.targetRpm === b.targetRpm;


/** +5% watts (rounded to 5, at least +5) and +2 RPM: small enough that a
 *  missed day doesn't matter, big enough to notice over a month. */
export function bumpTarget(t: ConditioningTarget): ConditioningTarget {
  return {
    ...t,
    targetWatts:
      t.targetWatts === null
        ? null
        : Math.max(t.targetWatts + 5, Math.round((t.targetWatts * 1.05) / 5) * 5),
    targetRpm: t.targetRpm === null ? null : t.targetRpm + 2,
  };
}

/** `base`, bumped once when the two newest pieces in `history` (newest
 *  first) were both done at exactly this target — same scheme too — and met
 *  or beat it. A piece of another scheme at the same watts never counts, and
 *  interval pieces never count at all (targetResult is null for them), so
 *  only steady targets step up by themselves. */
export function rollForward(history: readonly ConditioningLog[], base: ConditioningTarget): ConditioningTarget {
  const beaten = (log: ConditioningLog) => {
    const result = targetResult(log);
    return sameTarget(log, base) && (result === "met" || result === "well_above");
  };
  return history.length >= 2 && beaten(history[0]) && beaten(history[1]) ? bumpTarget(base) : base;
}

/** "effort 6" — null when no effort was picked. */
export function effortLabel(log: Pick<ConditioningLog, "effort">): string | null {
  return log.effort != null ? `effort ${log.effort}` : null;
}
