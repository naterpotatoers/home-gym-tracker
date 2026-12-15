import { CORE_JOBS, CORE_MENU, type CoreJob, type CoreMove } from "./data/core-menu";
import { ownedEquipmentIds } from "./data/equipment";
import { modalityById } from "./data/modalities";
import { exerciseLookup, variantKey, type ExerciseCatalog } from "./exercise-catalog";
import { estimatedMinutes, estimatedSeconds } from "./routine-time";
import type { BandRole, EquipmentId, MetricType, RoutineExercise, UnilateralMode } from "./types";

/**
 * The core finisher builder: pick the gear you have free and an intensity,
 * get a short circuit — one superset, rest after each round — drawn from
 * CORE_MENU. Pure and client-safe: the builder dialog previews, shuffles and
 * swaps with it, and the save action (buildCoreWorkout) rebuilds the rows
 * from the picked moves with the same functions, so the browser never sends
 * a row. Each person has one build, a routine overwritten on every save
 * (builtCoreRoutineId).
 */

export type CoreIntensity = "easy" | "medium" | "hard";

export const CORE_INTENSITIES: readonly CoreIntensity[] = ["easy", "medium", "hard"];

export const CORE_INTENSITY_LABELS: Record<CoreIntensity, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export function isCoreIntensity(value: unknown): value is CoreIntensity {
  return CORE_INTENSITIES.includes(value as CoreIntensity);
}

/** How an intensity shapes a build. Harder = harder moves and less rest —
 *  reps never go up (CORE_MENU caps them at 15). */
export const INTENSITY: Record<
  CoreIntensity,
  { moves: number; rounds: number; levels: readonly (1 | 2 | 3)[]; restSeconds: number }
> = {
  easy: { moves: 3, rounds: 2, levels: [1], restSeconds: 60 },
  medium: { moves: 3, rounds: 3, levels: [1, 2], restSeconds: 45 },
  hard: { moves: 4, rounds: 3, levels: [2, 3], restSeconds: 30 },
};

/** A finisher is short: a build never runs past this (estimatedSeconds). */
export const CORE_MAX_SECONDS = 600;

/** Gear you can switch off when it's busy or you'd rather not. Floor moves
 *  are always in. */
export type CoreGear = "bar" | "bands" | "dumbbell" | "hyper_pro";

export const CORE_GEAR: readonly { id: CoreGear; label: string; equipment: readonly EquipmentId[] }[] = [
  { id: "bar", label: "Pull-up bar", equipment: ["pull_up_bar"] },
  // The band moves anchor on the rack.
  { id: "bands", label: "Bands", equipment: ["monster_bands", "rack"] },
  { id: "dumbbell", label: "Dumbbell", equipment: ["dumbbells"] },
  { id: "hyper_pro", label: "Hyper Pro", equipment: ["hyper_pro"] },
];

const ALWAYS: readonly EquipmentId[] = ["floor"];

export function isCoreGear(value: unknown): value is CoreGear {
  return CORE_GEAR.some((g) => g.id === value);
}

/** A CORE_MENU move joined with its catalog variant — plain data for the
 *  builder dialog. */
export type CoreMoveOption = CoreMove & {
  name: string;
  metricType: MetricType;
  unilateralMode: UnilateralMode;
  bandRole: BandRole | null;
  requiredEquipment: readonly EquipmentId[];
};

/** The menu moves the catalog has and the gym owns the gear for; a move
 *  whose dose doesn't match how its exercise is measured (a hold with reps)
 *  drops out rather than prescribe nonsense. */
export function coreMoveOptions(
  catalog: ExerciseCatalog,
  owned: ReadonlySet<EquipmentId> = ownedEquipmentIds,
): CoreMoveOption[] {
  const { exerciseById, modalitiesByExercise } = exerciseLookup(catalog);
  return CORE_MENU.flatMap((move) => {
    const exercise = exerciseById.get(move.exerciseId);
    const variant = modalitiesByExercise.get(move.exerciseId)?.find((em) => em.modalityId === move.modalityId);
    if (!exercise || !variant) return [];
    if (modalityById.get(variant.modalityId)?.owned === false) return [];
    if (!variant.requiredEquipment.every((id) => owned.has(id))) return [];
    const fits = exercise.metricType === "time" ? !!move.seconds : exercise.metricType === "reps" && !!move.reps;
    if (!fits) return [];
    return [
      {
        ...move,
        name: exercise.name,
        metricType: exercise.metricType,
        unilateralMode: variant.defaultUnilateralMode,
        bandRole: variant.modalityId === "band" ? (variant.bandRoles[0] ?? null) : null,
        requiredEquipment: [...variant.requiredEquipment],
      },
    ];
  });
}

/** What a build is drawn from: the intensity, the gear switched on, a seed
 *  (same seed, same build), and moves to steer away from — the person's
 *  last build, as variant keys. */
export type CoreBuildInput = {
  intensity: CoreIntensity;
  gear: readonly CoreGear[];
  seed: number;
  avoid?: readonly string[];
};

function usableWith(move: CoreMoveOption, gear: readonly CoreGear[]): boolean {
  const have = new Set<EquipmentId>([...ALWAYS, ...CORE_GEAR.filter((g) => gear.includes(g.id)).flatMap((g) => g.equipment)]);
  return move.requiredEquipment.every((id) => have.has(id));
}

/** mulberry32 — small, seedable, good enough to deal moves. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The jobs a build fills, in circuit order: all four on Hard; otherwise
 *  the stability hold plus two of the other three, dealt from the seed. */
function jobsFor(intensity: CoreIntensity, random: () => number): CoreJob[] {
  const { moves } = INTENSITY[intensity];
  if (moves >= CORE_JOBS.length) return [...CORE_JOBS];
  const others = CORE_JOBS.filter((job) => job !== "stability");
  const dropped = new Set<CoreJob>();
  while (others.length - dropped.size > moves - 1) {
    dropped.add(others[Math.floor(random() * others.length)]);
  }
  return CORE_JOBS.filter((job) => !dropped.has(job));
}

/** How far a move's level is from the intensity's (0 = one of them). */
function levelDistance(move: CoreMoveOption, intensity: CoreIntensity): number {
  return Math.min(...INTENSITY[intensity].levels.map((l) => Math.abs(l - move.level)));
}

/** One move for `job`: at the intensity's levels (the nearest level when
 *  the gear leaves none — never further than `maxDistance`), not already in
 *  the build, steering clear of `avoid` when there's another choice. The
 *  intensity's top level is dealt twice as often, so a Hard build leans
 *  hard. */
function pickFor(
  job: CoreJob,
  options: readonly CoreMoveOption[],
  input: CoreBuildInput,
  taken: ReadonlySet<string>,
  random: () => number,
  maxDistance = Infinity,
): CoreMoveOption | null {
  const { levels } = INTENSITY[input.intensity];
  const distance = (o: CoreMoveOption) => levelDistance(o, input.intensity);
  const usable = options.filter(
    (o) => o.job === job && !taken.has(o.exerciseId) && usableWith(o, input.gear) && distance(o) <= maxDistance,
  );
  if (usable.length === 0) return null;
  const nearest = Math.min(...usable.map(distance));
  const pool = usable.filter((o) => distance(o) === nearest);
  const avoid = new Set(input.avoid ?? []);
  const fresh = pool.filter((o) => !avoid.has(variantKey(o.exerciseId, o.modalityId)));
  const from = fresh.length > 0 ? fresh : pool;
  const top = Math.max(...levels);
  const dealt = from.flatMap((o) => (o.level === top ? [o, o] : [o]));
  return dealt[Math.floor(random() * dealt.length)];
}

/** A build: one move per job, in job order. A job the gear can't fill at
 *  all is left out. */
export function buildCircuit(options: readonly CoreMoveOption[], input: CoreBuildInput): CoreMoveOption[] {
  const random = seeded(input.seed);
  const picks: CoreMoveOption[] = [];
  for (const job of jobsFor(input.intensity, random)) {
    const pick = pickFor(job, options, input, new Set(picks.map((p) => p.exerciseId)), random);
    if (pick) picks.push(pick);
  }
  return picks;
}

/** The build with move `index` re-dealt — another move for the same job,
 *  no further from the intensity than the one it replaces (a swap on Easy
 *  never deals a harder move); unchanged when there is no other. */
export function swapMove(
  options: readonly CoreMoveOption[],
  picks: readonly CoreMoveOption[],
  index: number,
  input: CoreBuildInput,
): CoreMoveOption[] {
  const current = picks[index];
  if (!current) return [...picks];
  const taken = new Set(picks.map((p) => p.exerciseId));
  const pick = pickFor(current.job, options, input, taken, seeded(input.seed), levelDistance(current, input.intensity));
  return pick ? picks.map((p, i) => (i === index ? pick : p)) : [...picks];
}

/**
 * The build as routine rows: one superset, every row the same rounds and
 * the same rest (the runner rests once per round, after the last move), no
 * RIR. Holds take the intensity's seconds. A draw that would run past
 * CORE_MAX_SECONDS loses a round.
 */
export function coreRows(
  routineId: string,
  picks: readonly CoreMoveOption[],
  intensity: CoreIntensity,
): RoutineExercise[] {
  const { rounds, restSeconds } = INTENSITY[intensity];
  const hold = CORE_INTENSITIES.indexOf(intensity);
  const rowsFor = (sets: number): RoutineExercise[] =>
    picks.map((move, i) => ({
      routineId,
      order: i + 1,
      exerciseId: move.exerciseId,
      modalityId: move.modalityId,
      bandRole: move.bandRole,
      unilateralMode: move.unilateralMode,
      sets,
      repMin: move.seconds ? null : (move.reps?.[0] ?? null),
      repMax: move.seconds ? null : (move.reps?.[1] ?? null),
      durationSeconds: move.seconds ? move.seconds[hold] : null,
      restSeconds,
      targetRir: null,
      supersetGroup: picks.length > 1 ? "A" : null,
      notes: move.note,
      conditioning: null,
    }));
  for (let sets = rounds; sets > 1; sets--) {
    const rows = rowsFor(sets);
    if (estimatedSeconds(rows) <= CORE_MAX_SECONDS) return rows;
  }
  return rowsFor(1);
}

/** "~8 min · no rest between moves, 45 s after each round" — the rounds
 *  are on the superset frame beneath it. */
export function circuitSummary(rows: readonly RoutineExercise[]): string {
  if (rows.length === 0) return "";
  const rest = `${rows[0].restSeconds} s after each round`;
  return `~${estimatedMinutes(rows)} min · ${rows.length > 1 ? `no rest between moves, ${rest}` : rest}`;
}

/** One row's dose: "10–12 reps", "6/side", "30 s", "20 s/side". */
export function doseLabel(row: Pick<RoutineExercise, "repMin" | "repMax" | "durationSeconds" | "unilateralMode">): string {
  const side = row.unilateralMode === "single_side" ? "/side" : "";
  if (row.durationSeconds !== null) return `${row.durationSeconds} s${side}`;
  const reps = row.repMin === row.repMax || row.repMin === null ? `${row.repMax}` : `${row.repMin}–${row.repMax}`;
  return side ? `${reps}${side}` : `${reps} reps`;
}

/** Each person's one build — a core routine (the `_core` suffix) that every
 *  save overwrites. */
export function builtCoreRoutineId(clientId: string): string {
  return `r_${clientId}_built_core`;
}

export function isBuiltCoreRoutine(routineId: string): boolean {
  return /^r_.+_built_core$/.test(routineId);
}

export function builtCoreName(intensity: CoreIntensity): string {
  return `Core: ${CORE_INTENSITY_LABELS[intensity]} circuit`;
}

/**
 * The save action's payload, checked: a known intensity and 1–4 moves, each
 * on the menu (and in the catalog), no exercise twice. Throws a readable
 * message — the action returns it.
 */
export function parseCoreBuild(
  intensity: unknown,
  moves: unknown,
  options: readonly CoreMoveOption[],
): { intensity: CoreIntensity; picks: CoreMoveOption[] } {
  if (!isCoreIntensity(intensity)) throw new Error("Pick an intensity.");
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > CORE_JOBS.length) {
    throw new Error(`A core build has 1–${CORE_JOBS.length} moves.`);
  }
  const picks = moves.map((m: unknown) => {
    const { exerciseId, modalityId } = (m ?? {}) as { exerciseId?: unknown; modalityId?: unknown };
    const option = options.find((o) => o.exerciseId === exerciseId && o.modalityId === modalityId);
    if (!option) throw new Error(`${String(exerciseId)} (${String(modalityId)}) isn't a core builder move.`);
    return option;
  });
  if (new Set(picks.map((p) => p.exerciseId)).size !== picks.length) {
    throw new Error("A core build uses each exercise once.");
  }
  return { intensity, picks };
}
