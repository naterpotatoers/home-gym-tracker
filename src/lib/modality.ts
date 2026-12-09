import { bandById, dumbbells } from "./data/equipment";
import { BASELINE_MODALITY_ID, modalityById } from "./data/modalities";
import { exerciseLookup, isStrengthPattern, type ExerciseCatalog } from "./exercise-catalog";
import type { GymData } from "./gym-data";
import { clamp } from "./math";
import type {
  ClientId,
  ExerciseId,
  ExerciseModality,
  LoadPrecision,
  ModalityId,
  MuscleId,
  SetLog,
  UnilateralMode,
} from "./types";

// ---------------------------------------------------------------------------
// Muscle scores under a modality
// ---------------------------------------------------------------------------

/**
 * Base scores with the modality's modifiers applied, clamped to 0-10.
 *
 * A modifier only ever ADJUSTS a muscle the exercise already involves — it
 * never introduces one. The dumbbell modality adds +3 rotator_cuff, but a
 * dumbbell bicep curl still doesn't work the rotator cuff, so the delta has
 * nothing to apply to. Modality changes emphasis; it doesn't change anatomy.
 */
export function effectiveScores(
  catalog: ExerciseCatalog,
  exerciseId: ExerciseId,
  modalityId: ModalityId,
): Map<MuscleId, number> {
  const out = new Map<MuscleId, number>();
  const { exerciseById, scoresByExercise } = exerciseLookup(catalog);
  const exercise = exerciseById.get(exerciseId);
  // Mobility and conditioning carry no scores and are excluded from volume.
  if (!exercise || !isStrengthPattern(exercise.pattern)) return out;

  for (const row of scoresByExercise.get(exerciseId) ?? []) {
    out.set(row.muscleId, row.score);
  }
  const modality = modalityById.get(modalityId);
  if (!modality) return out;

  for (const mod of modality.muscleModifiers) {
    const base = out.get(mod.muscleId);
    if (base === undefined) continue; // adjust only, never introduce
    out.set(mod.muscleId, clamp(base + mod.delta, 0, 10));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Load of a single set
// ---------------------------------------------------------------------------

export type SetLoad = {
  /** Total pounds moved per rep, or null when the load has no magnitude. */
  lbs: number | null;
  precision: LoadPrecision;
  /** Total reps across both sides. */
  totalReps: number;
};

const MAX_DUMBBELL_LBS = Math.max(...dumbbells.map((d) => d.weightLbs));

/** Anything naming an exercise × modality variant — a SetLog, a
 *  RoutineExercise, or a bare pair. */
export type VariantRef = { exerciseId: ExerciseId; modalityId: ModalityId };

/** The catalog row behind a variant — its authored load shape. */
export function variantOf(
  catalog: ExerciseCatalog,
  ref: VariantRef,
): ExerciseModality | undefined {
  return exerciseLookup(catalog)
    .modalitiesByExercise.get(ref.exerciseId)
    ?.find((em) => em.modalityId === ref.modalityId);
}

/** How many implements move in a single rep. The variant says so where it's
 *  authored (goblet squat: one; split squat: one per hand); otherwise infer
 *  from the unilateral mode. The inference overcounts an alternating curl
 *  (one dumbbell per rep) — author `implements: 1` on such variants. */
export function implementsPerRep(
  catalog: ExerciseCatalog,
  ref: VariantRef & { unilateralMode: UnilateralMode },
): number {
  if (ref.modalityId !== "dumbbell") return 1;
  const authored = variantOf(catalog, ref)?.implements;
  if (authored) return authored;
  return ref.unilateralMode === "single_side" ? 1 : 2;
}

/** Sides worked. Reps are stored PER SIDE, so this is the multiplier. */
export function sidesWorked(set: Pick<SetLog, "unilateralMode">): number {
  return set.unilateralMode === "bilateral" ? 1 : 2;
}

/**
 * What a set actually loaded. Handles every load shape: plates, dumbbells
 * (per-implement), an ankle weight (one, on the working leg), bodyweight ±
 * added weight, band resistance (approximate range), band assistance
 * (subtracts) — and cardio, which has no pounds at all. Exhaustive: a new
 * modality is a compile error here, never a silent fall into the band math.
 */
export function setLoad(data: GymData, set: SetLog): SetLoad {
  const totalReps = (set.reps ?? 0) * sidesWorked(set);
  switch (set.modalityId) {
    case "barbell":
    case "machine":
    case "ankle_weight":
      return { lbs: set.weightLbs, precision: "exact", totalReps };
    case "cardio":
      // Watts and RPM live in SetLog.conditioning — never a pound value.
      return { lbs: null, precision: "exact", totalReps };
    case "dumbbell":
    case "bodyweight":
    case "band":
      return liftedLoad(data, set, totalReps);
    default: {
      const unhandled: never = set.modalityId;
      throw new Error(`setLoad: unhandled modality ${String(unhandled)}`);
    }
  }
}

function liftedLoad(data: GymData, set: SetLog, totalReps: number): SetLoad {
  const bodyweight = bodyweightOn(data, set);

  if (set.modalityId === "dumbbell") {
    if (set.weightLbs === null) return { lbs: null, precision: "exact", totalReps };
    const dumbbellLbs = set.weightLbs * implementsPerRep(data, set);
    // A dumbbell-weighted pull-up moves the lifter too — same scale as the
    // bodyweight variant, or the two would chart as unrelated lifts.
    if (variantOf(data, set)?.loadIncludesBodyweight) {
      if (bodyweight === null) return { lbs: null, precision: "exact", totalReps };
      return { lbs: bodyweight + dumbbellLbs, precision: "exact", totalReps };
    }
    return { lbs: dumbbellLbs, precision: "exact", totalReps };
  }

  if (set.modalityId === "bodyweight") {
    if (bodyweight === null) {
      return { lbs: null, precision: "exact", totalReps };
    }
    return { lbs: bodyweight + (set.addedWeightLbs ?? 0), precision: "exact", totalReps };
  }

  // Band. Precision comes from the specific band, not the modality: loop bands
  // publish a tension range, hip bands publish nothing at all.
  const band = set.bandId ? bandById.get(set.bandId) : undefined;
  if (!band) {
    return { lbs: null, precision: "approximate", totalReps };
  }

  if (band.family === "hip") {
    // Hip bands have no lb rating — rank only.
    return { lbs: null, precision: "ordinal", totalReps };
  }

  const midpoint = (band.minLbs + band.maxLbs) / 2;

  if (set.bandRole === "assistance") {
    if (bodyweight === null) {
      return { lbs: null, precision: "approximate", totalReps };
    }
    // The band takes load OFF. Ascending tension is an advantage here: most
    // help at the bottom, where the lifter is weakest.
    return { lbs: Math.max(0, bodyweight - midpoint), precision: "approximate", totalReps };
  }

  return { lbs: midpoint, precision: "approximate", totalReps };
}

/** Bodyweight from the most recent weigh-in on or before the set's session. */
function bodyweightOn(data: GymData, set: SetLog): number | null {
  const session = data.sessionById.get(set.sessionId);
  if (!session) return null;
  return latestBodyweight(data, session.clientId, session.date);
}

export function latestBodyweight(
  data: GymData,
  clientId: ClientId,
  onOrBefore: string,
): number | null {
  let best: { date: string; lbs: number } | null = null;
  for (const w of data.weighIns) {
    if (w.clientId !== clientId) continue;
    if (w.date > onOrBefore) continue;
    if (!best || w.date > best.date) best = { date: w.date, lbs: w.bodyweightLbs };
  }
  return best?.lbs ?? null;
}

// ---------------------------------------------------------------------------
// e1RM
// ---------------------------------------------------------------------------

/** Epley's multiplier: e1RM = load × epleyFactor(reps). The one place the
 *  formula lives — e1RM and its inverse both go through it. */
function epleyFactor(reps: number): number {
  return 1 + reps / 30;
}

/**
 * Epley estimated 1RM. Returns null for anything without a real load — a hip
 * band set has no magnitude, so there is nothing to extrapolate from — for
 * ankle-weight work (a 5 lb lever load says nothing about a max; it
 * progresses by reps), and for non-strength exercises (a stretch or bike
 * piece logged with reps is not a lift).
 */
export function e1rm(data: GymData, set: SetLog): number | null {
  if (set.modalityId === "ankle_weight") return null;
  if (!isStrengthPattern(data.exerciseById.get(set.exerciseId)?.pattern)) return null;
  const load = setLoad(data, set);
  if (load.precision === "ordinal") return null;
  // No load, or none entered (a dumbbell set left at 0 lb): nothing to
  // extrapolate. An e1RM of 0 would make the next real set a "PR (prev 0 lb)".
  if (load.lbs === null || load.lbs <= 0 || set.reps === null || set.reps <= 0) return null;
  if (set.isWarmup) return null;
  return load.lbs * epleyFactor(set.reps);
}

/** e1RM must rise this much to count as progress (rounding noise below). */
export const MIN_E1RM_GAIN = 0.01;

/** Whether e1RM `best` is a real improvement on `prior` — the one bar for
 *  the stall check and the recap's PR badge. */
export function beatsE1rm(best: number, prior: number): boolean {
  return best >= prior * (1 + MIN_E1RM_GAIN);
}

/** Epley inverted: the weight that lands `reps` at this e1RM. Total pounds per
 *  rep, same basis as e1RM itself. */
export function weightForReps(e1rmLbs: number, reps: number): number {
  return e1rmLbs / epleyFactor(reps);
}

export function bestE1rm(data: GymData, sets: readonly SetLog[]): number | null {
  let best: number | null = null;
  for (const set of sets) {
    const value = e1rm(data, set);
    if (value !== null && (best === null || value > best)) best = value;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Load factors: seeded, then measured from the client's own sets
// ---------------------------------------------------------------------------

export type LoadFactor = {
  /** Null when there is nothing honest to say: bodyweight and band loads are
   *  "not comparable to a bar" (seedLoadFactor null) until the client's own
   *  sets measure a ratio. Callers must skip cross-modality transfer then. */
  factor: number | null;
  /** The seeded factor — the variant's override, else the modality's. */
  seed: number | null;
  source: "seed" | "measured";
  /** Working sets found for this modality. */
  sampleSize: number;
  sessionCount: number;
  /**
   * True when the heaviest set used the heaviest implement available. The ratio
   * is then a floor, not a measurement: Nate cannot load dumbbell bench past
   * 100 lb total, so extra reps inflate the denominator and the measured factor
   * understates his real dumbbell:barbell ratio. `effectiveLoadFactor` falls
   * back to the seed in this case.
   */
  ceilingLimited: boolean;
};

const MIN_SETS = 6;
const MIN_SESSIONS = 3;

/** Completed working sets for one client, optionally narrowed to an exercise
 *  or variant. The shared filter behind every strength stat, so "counts
 *  toward a PR" means one thing. */
export function workingSets(
  data: GymData,
  clientId: ClientId,
  exerciseId?: ExerciseId,
  modalityId?: ModalityId,
): SetLog[] {
  return data.setLogs.filter((set) => {
    if (exerciseId && set.exerciseId !== exerciseId) return false;
    if (modalityId && set.modalityId !== modalityId) return false;
    if (set.isWarmup || !set.completed) return false;
    return data.sessionById.get(set.sessionId)?.clientId === clientId;
  });
}

/**
 * The client's own measured ratio for a variant, or the seeded heuristic when
 * there isn't enough data. Per-client on purpose — Lidia's dumbbell:barbell
 * ratio will not match Nate's.
 *
 * The seed is never overwritten in the data files; this returns which source
 * it used so the UI can say so.
 */
export function deriveLoadFactor(
  data: GymData,
  clientId: ClientId,
  exerciseId: ExerciseId,
  modalityId: ModalityId,
): LoadFactor {
  const modality = modalityById.get(modalityId);
  const override = variantOf(data, { exerciseId, modalityId })?.loadFactorOverride;
  const seed = override ?? modality?.seedLoadFactor ?? null;

  const sets = workingSets(data, clientId, exerciseId, modalityId);
  const sessionCount = new Set(sets.map((s) => s.sessionId)).size;
  const fallback: LoadFactor = {
    factor: seed,
    seed,
    source: "seed",
    sampleSize: sets.length,
    sessionCount,
    ceilingLimited: false,
  };

  if (modalityId === BASELINE_MODALITY_ID) return { ...fallback, factor: 1 };
  if (sets.length < MIN_SETS || sessionCount < MIN_SESSIONS) return fallback;

  const baselineSets = workingSets(data, clientId, exerciseId, BASELINE_MODALITY_ID);
  const baseline = bestE1rm(data, baselineSets);
  const mine = bestE1rm(data, sets);
  if (baseline === null || mine === null || baseline <= 0) return fallback;

  const ceilingLimited =
    modalityId === "dumbbell" &&
    sets.some((s) => s.weightLbs !== null && s.weightLbs >= MAX_DUMBBELL_LBS);

  return {
    factor: mine / baseline,
    seed,
    source: "measured",
    sampleSize: sets.length,
    sessionCount,
    ceilingLimited,
  };
}

/**
 * The factor to actually use in load math. Prefers a measured ratio, but falls
 * back to the seed when the measurement is ceiling-limited, since a number
 * produced by an equipment cap is worse than an honest estimate.
 */
export function effectiveLoadFactor(
  data: GymData,
  clientId: ClientId,
  exerciseId: ExerciseId,
  modalityId: ModalityId,
): LoadFactor {
  const derived = deriveLoadFactor(data, clientId, exerciseId, modalityId);
  if (derived.source === "measured" && derived.ceilingLimited) {
    return { ...derived, factor: derived.seed ?? derived.factor };
  }
  return derived;
}


/**
 * The load a set was done at, straight from its fields — needs no weigh-in:
 * implement pounds for barbell/dumbbell/machine/ankle weights, the ADDED
 * pounds for bodyweight work (plain bodyweight = 0). Null for bands and
 * cardio, which don't rank by pounds. For comparing sets of ONE variant
 * (heaviest set, progress); totals and e1RMs go through setLoad.
 */
export function fieldLoad(set: Pick<SetLog, "modalityId" | "weightLbs" | "addedWeightLbs">): number | null {
  switch (set.modalityId) {
    case "barbell":
    case "dumbbell":
    case "machine":
    case "ankle_weight":
      return set.weightLbs;
    case "bodyweight":
      return set.addedWeightLbs ?? 0;
    case "band":
    case "cardio":
      return null;
  }
}
