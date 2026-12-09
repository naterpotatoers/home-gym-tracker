import { CLIENT_COLORS } from "./data/clients";
import {
  MAX_ALIASES,
  MAX_CUE_LENGTH,
  MAX_CUES,
  MAX_PRIMARY_MUSCLES,
  MAX_SCORED_MUSCLES,
  ROLE_SCORES,
  scoreForRole,
} from "./exercise-catalog";
import { nameKey, normalizeName, parseCues } from "./names";
import { parseIntervalScheme } from "./conditioning";
import { parseDuration } from "./periods";
import { isRunKind } from "./running";
import { bandById, equipment } from "./data/equipment";
import type { ClientRow } from "./db/mappers";
import { foodCategories } from "./data/food-categories";
import { modalities } from "./data/modalities";
import { muscles } from "./data/muscles";
import type {
  BandId,
  BandRole,
  ConditioningTarget,
  EquipmentId,
  ExerciseModality,
  ExperienceLevel,
  FoodCategoryId,
  Goal,
  MetricType,
  ModalityId,
  MovementPattern,
  MuscleId,
  RoutineExercise,
  RunKind,
  SessionCondition,
  SetLog,
  UnilateralMode,
} from "./types";

/**
 * The database stores foreign keys into reference data as plain text — the id
 * unions only exist at compile time. Server actions run these guards before
 * writing so a malformed request cannot insert a dangling reference.
 *
 * Exercise ids are NOT here: exercises are database rows now, validated
 * against the live table via `assertExerciseIds` in actions/exercises.ts.
 */
const modalityIds = new Set<string>(modalities.map((m) => m.id));
const foodCategoryIds = new Set<string>(foodCategories.map((c) => c.id));
const muscleIds = new Set<string>(muscles.map((m) => m.id));
const equipmentIds = new Set<string>(equipment.map((e) => e.id));

export function isModalityId(id: string): id is ModalityId {
  return modalityIds.has(id);
}

export function isFoodCategoryId(id: string): id is FoodCategoryId {
  return foodCategoryIds.has(id);
}

export function isMuscleId(id: string): id is MuscleId {
  return muscleIds.has(id);
}

export function isEquipmentId(id: string): id is EquipmentId {
  return equipmentIds.has(id);
}

const conditions = new Set<string>(["rough", "tired", "normal", "good", "great"]);

export function isSessionCondition(value: string): value is SessionCondition {
  return conditions.has(value);
}

// Closed TS enums with no data file — literal arrays, kept in sync with
// types.ts by their type annotations. BAND_ROLES and UNILATERAL_MODES are
// exported for UIs that render one control per member; pattern and metric
// pickers use PATTERN_ORDER / METRIC_ORDER (exercise-catalog.ts).
const movementPatterns: readonly MovementPattern[] = [
  "squat", "hinge", "lunge", "push_h", "push_v", "pull_h", "pull_v",
  "carry", "core", "isolation", "mobility", "conditioning",
];
const metricTypes: readonly MetricType[] = ["reps", "time", "distance"];
export const BAND_ROLES: readonly BandRole[] = ["resistance", "assistance"];
export const UNILATERAL_MODES: readonly UnilateralMode[] = [
  "bilateral", "alternating", "single_side",
];
/** Display labels — Records over the unions, so adding a member without a
 *  label is a compile error; the member lists derive from them. */
export const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};
export const EXPERIENCE_LEVELS = Object.keys(EXPERIENCE_LABELS) as ExperienceLevel[];
export const GOAL_LABELS: Record<Goal, string> = {
  "general-fitness": "General fitness",
  strength: "Strength",
  hypertrophy: "Hypertrophy",
  "fat-loss": "Fat loss",
};
export const GOALS = Object.keys(GOAL_LABELS) as Goal[];

/** Programs cap out at a year of weeks — shared by actions and the grid UI. */
export const MAX_PROGRAM_WEEKS = 52;

/** Local ISO day string (YYYY-MM-DD) — the app's only date wire format. */
export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

const movementPatternSet = new Set<string>(movementPatterns);
const metricTypeSet = new Set<string>(metricTypes);
const bandRoleSet = new Set<string>(BAND_ROLES);
const unilateralModeSet = new Set<string>(UNILATERAL_MODES);
const experienceLevelSet = new Set<string>(EXPERIENCE_LEVELS);
const goalSet = new Set<string>(GOALS);

export function isMovementPattern(value: string): value is MovementPattern {
  return movementPatternSet.has(value);
}

export function isMetricType(value: string): value is MetricType {
  return metricTypeSet.has(value);
}

export function isBandRole(value: string): value is BandRole {
  return bandRoleSet.has(value);
}

export function isUnilateralMode(value: string): value is UnilateralMode {
  return unilateralModeSet.has(value);
}

export function isExperienceLevel(value: string): value is ExperienceLevel {
  return experienceLevelSet.has(value);
}

export function isGoal(value: string): value is Goal {
  return goalSet.has(value);
}

function isBandId(id: string): id is BandId {
  return bandById.has(id as BandId);
}

function isCount(value: number | null, max: number): boolean {
  return value === null || (Number.isInteger(value) && value >= 0 && value <= max);
}

function isAmount(value: number | null, max: number): boolean {
  return value === null || (Number.isFinite(value) && value >= 0 && value <= max);
}

/**
 * Everything a SetLog write can get wrong that the database won't catch
 * (band_id is plain text; the numeric columns are unconstrained). Returns the
 * first problem, or null. Exercise ids are checked separately against the
 * live table.
 */
export function setLogProblem(set: SetLog): string | null {
  if (!isModalityId(set.modalityId)) return `bad modality id ${set.modalityId}`;
  if (!isUnilateralMode(set.unilateralMode)) return `bad unilateral mode ${set.unilateralMode}`;
  if (set.side !== null && set.side !== "left" && set.side !== "right") {
    return `bad side ${set.side}`;
  }
  if (set.bandId !== null && !isBandId(set.bandId)) return `bad band id ${set.bandId}`;
  if (set.bandRole !== null && !isBandRole(set.bandRole)) return `bad band role ${set.bandRole}`;
  if (!Number.isInteger(set.position) || set.position < 1) return `bad position ${set.position}`;
  if (!Number.isInteger(set.setNumber) || set.setNumber < 1) return `bad set number ${set.setNumber}`;
  if (!isCount(set.reps, 1000)) return `bad reps ${set.reps}`;
  if (!isCount(set.rir, 10)) return `bad RIR ${set.rir}`;
  if (!isAmount(set.weightLbs, 2000)) return `bad weight ${set.weightLbs}`;
  if (!isAmount(set.addedWeightLbs, 2000)) return `bad added weight ${set.addedWeightLbs}`;
  if (!isAmount(set.durationSeconds, 86_400)) return `bad duration ${set.durationSeconds}`;
  if (!isAmount(set.distanceFeet, 1_000_000)) return `bad distance ${set.distanceFeet}`;
  if (set.conditioning) {
    const c = set.conditioning;
    const problem = conditioningTargetProblem(c);
    if (problem) return problem;
    if (!isCount(c.avgWatts, 3000) || !isCount(c.maxWatts, 3000)) return "Watts must be 0–3000.";
    if (!isCount(c.avgRpm, 300)) return "RPM must be 0–300.";
    if (!isCount(c.calories, 5000)) return "Calories must be 0–5000.";
    if (c.effort != null && (!isCount(c.effort, 10) || c.effort < 1)) return "Effort must be 1–10.";
  }
  return null;
}

/** A conditioning target's rules — the same CHECKs the database enforces. */
function conditioningTargetProblem(t: ConditioningTarget): string | null {
  if (t.intervalScheme !== null && !parseIntervalScheme(t.intervalScheme)) {
    return `bad interval scheme ${t.intervalScheme}`;
  }
  if (t.targetWatts !== null && (!isCount(t.targetWatts, 2000) || t.targetWatts < 1)) {
    return "Target watts must be 1–2000.";
  }
  if (t.targetRpm !== null && (!isCount(t.targetRpm, 250) || t.targetRpm < 1)) {
    return "Target RPM must be 1–250.";
  }
  return null;
}

/**
 * Everything a routine prescription can get wrong that the database won't
 * catch (modality/band/unilateral ids are plain text; the numbers are
 * unconstrained ints). First problem or null. Exercise ids are checked
 * separately against the live table.
 */
export function routineExerciseProblem(row: RoutineExercise): string | null {
  if (!isModalityId(row.modalityId)) return `bad modality id ${row.modalityId}`;
  if (row.bandRole !== null && !isBandRole(row.bandRole)) return `bad band role ${row.bandRole}`;
  if (!isUnilateralMode(row.unilateralMode)) return `bad unilateral mode ${row.unilateralMode}`;
  if (!Number.isInteger(row.sets) || row.sets < 1 || row.sets > 20) return `bad set count ${row.sets}`;
  if (!isCount(row.repMin, 100) || !isCount(row.repMax, 100)) return "Reps must be 0–100.";
  if (row.repMin !== null && row.repMax !== null && row.repMin > row.repMax) {
    return "Rep range minimum is above the maximum.";
  }
  if (!isCount(row.durationSeconds, 3600)) return "Duration must be at most an hour.";
  if (!isCount(row.restSeconds, 1800)) return "Rest must be 0–30 minutes.";
  if (!isCount(row.targetRir, 10)) return "Target RIR must be 0–10.";
  if (row.supersetGroup !== null && (row.supersetGroup.length === 0 || row.supersetGroup.length > 20)) {
    return "Superset label must be 1–20 characters.";
  }
  if (row.conditioning) return conditioningTargetProblem(row.conditioning);
  return null;
}

/** Whole-list rules for a structural set sync: positions are the session's
 *  performed order, so they must be exactly 1..n with no duplicates (the DB
 *  enforces uniqueness too). Ids must be unique. */
export function setListProblem(sets: readonly Pick<SetLog, "id" | "position">[]): string | null {
  const ids = new Set(sets.map((s) => s.id));
  if (ids.size !== sets.length) return "duplicate set id";
  const positions = sets.map((s) => s.position).sort((a, b) => a - b);
  if (positions.some((p, i) => p !== i + 1)) return "set positions must run 1..n";
  return null;
}

/** Band work never carries pounds: its load comes from the band (a tension
 *  range, or rank only for hip bands). Strip any stray weight a modality swap
 *  left behind so ordinal work can't acquire a lbs value at write time.
 *  Ankle-weight work is the mirror case: the strapped weight is the load, so
 *  a stray band or added weight is dropped. */
export function normalizeSetLog(set: SetLog): SetLog {
  if (set.modalityId === "ankle_weight") {
    // The ankle weight IS the load: no band, no "added" weight on top.
    if (set.bandId === null && set.addedWeightLbs === null) return set;
    return { ...set, bandId: null, bandRole: null, addedWeightLbs: null };
  }
  if (set.modalityId !== "band") return set;
  if (set.weightLbs === null && set.addedWeightLbs === null) return set;
  return { ...set, weightLbs: null, addedWeightLbs: null };
}

// ---------------------------------------------------------------------------
// Form parsing — pure, so the actions stay thin and the rules stay testable
// ---------------------------------------------------------------------------

/** What a server action reads a form through — FormData satisfies it. */
export type FormFields = { get(name: string): FormDataEntryValue | null };

/** The launcher's "Bike warm-up" checkbox (src/lib/warmup.ts). */
export const BIKE_WARMUP_FIELD = "bike_warmup";

/** Checked → "on"; an unchecked checkbox is simply absent from the form. */
export function parseBikeWarmup(form: FormFields): boolean {
  return form.get(BIKE_WARMUP_FIELD) === "on";
}

export type RunForm = {
  date: string;
  distanceMiles: number;
  durationSeconds: number;
  kind: RunKind;
  notes: string;
};

/** The hand-log run form: miles + moving time ("42:07" / "1:05:20"); pace is
 *  derived, never stored. */
export function parseRunForm(form: FormFields): RunForm | { error: string } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const date = text("date");
  const miles = Number(text("miles"));
  const durationSeconds = parseDuration(text("time"));
  const kind = text("kind") || "easy";
  if (!isIsoDate(date)) return { error: "Pick a valid date." };
  if (!Number.isFinite(miles) || miles <= 0 || miles > 200) {
    return { error: "Distance must be between 0 and 200 miles." };
  }
  if (durationSeconds === null || durationSeconds <= 0 || durationSeconds > 48 * 3600) {
    return { error: "Time looks off — use 42:07 or 1:05:20." };
  }
  if (!isRunKind(kind)) return { error: "Pick a run type." };
  return {
    date,
    distanceMiles: Math.round(miles * 100) / 100,
    durationSeconds,
    kind,
    notes: text("notes"),
  };
}

/** The editable profile columns, typed against ClientRow so the snake_case
 *  keys can't drift from the mapper/schema. */
export type ProfileRow = Pick<
  ClientRow,
  | "first_name"
  | "date_of_birth"
  | "height_inches"
  | "experience_level"
  | "goal"
  | "color"
  | "notes"
>;

const PRESET_COLORS = new Set<string>(CLIENT_COLORS.map((c) => c.hex));

/** Validate the profile form. Returns a user-facing message instead of
 *  throwing — the forms show it inline via useActionState. `currentColor`
 *  (the person's stored color) stays valid even when it isn't a preset. */
export function parseProfile(
  form: FormFields,
  currentColor: string | null = null,
): ProfileRow | { error: string } {
  const text = (name: string) => String(form.get(name) ?? "");
  const firstName = text("firstName").trim();
  const dateOfBirth = text("dateOfBirth");
  const heightInches = Number(form.get("heightInches") ?? 0);
  const experienceLevel = text("experienceLevel");
  const goal = text("goal");
  const color = text("color");
  const notes = text("notes").trim();

  if (!firstName) return { error: "A client needs a name." };
  if (!isIsoDate(dateOfBirth)) return { error: "Pick a date of birth." };
  if (!Number.isFinite(heightInches) || heightInches < 24 || heightInches > 96) {
    return { error: "Height must be between 24 and 96 inches." };
  }
  if (!isExperienceLevel(experienceLevel)) return { error: "Pick an experience level." };
  if (!isGoal(goal)) return { error: "Pick a goal." };
  if (color !== "" && !PRESET_COLORS.has(color) && color !== currentColor) {
    return { error: "Pick one of the preset colors." };
  }

  return {
    first_name: firstName,
    date_of_birth: dateOfBirth,
    height_inches: heightInches,
    experience_level: experienceLevel,
    goal,
    color: color || null,
    notes,
  };
}

/** The end-of-workout check-in. */
export type FinishPayload = {
  durationMinutes: number | null;
  notes: string;
  /** Session RPE 1-10, optional. */
  rpe: number | null;
  condition: SessionCondition | null;
};

export function finishProblem(payload: FinishPayload): string | null {
  const { rpe, condition, durationMinutes } = payload;
  if (rpe !== null && (!Number.isInteger(rpe) || rpe < 1 || rpe > 10)) return `bad rpe ${rpe}`;
  if (condition !== null && !isSessionCondition(condition)) return `bad condition ${condition}`;
  if (durationMinutes !== null && !isCount(durationMinutes, 24 * 60)) {
    return `bad duration ${durationMinutes}`;
  }
  return null;
}

/** An in-app path safe to redirect to — never another origin ("//evil",
 *  "https://…", "/\\evil"). */
export function isLocalPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
}

// ---------------------------------------------------------------------------
// Exercise authoring
// ---------------------------------------------------------------------------

/** The /exercises editor's whole-exercise save. */
export type ExercisePayload = {
  name: string;
  aliases: string[];
  /** Coaching cues, in order — "Explain exercise". */
  cues: string[];
  pattern: MovementPattern;
  metricType: MetricType;
  isCompound: boolean;
  scores: { muscleId: MuscleId; score: number }[];
  modalities: Omit<ExerciseModality, "exerciseId">[];
};

/** What a save actually stores: name and aliases trimmed and
 *  single-spaced, cues cleaned and de-duplicated (parseCues). Validate this,
 *  not the raw payload — four typed cues with one repeat is three cues. */
export function normalizeExercisePayload(payload: ExercisePayload): ExercisePayload {
  return {
    ...payload,
    name: normalizeName(payload.name),
    aliases: payload.aliases.map(normalizeName),
    cues: parseCues(payload.cues),
  };
}

/**
 * Everything an exercise save can get wrong, as the first user-facing problem
 * or null — run it on normalizeExercisePayload's output. Muscle scores are authored as roles (see exercise-catalog.ts) —
 * the guardrail against inflated profiles skewing the heat map. Zero score
 * rows is fine (the mobility convention).
 */
export function exercisePayloadProblem(payload: ExercisePayload): string | null {
  if (!payload.name.trim()) return "Exercise needs a name.";
  if (!isMovementPattern(payload.pattern)) {
    return `bad pattern ${payload.pattern}`;
  }
  if (!isMetricType(payload.metricType)) {
    return `bad metric type ${payload.metricType}`;
  }

  if (payload.aliases.length > MAX_ALIASES) {
    return `Too many aliases — ${MAX_ALIASES} at most.`;
  }
  const ownNameKey = nameKey(payload.name);
  const seenAliases = new Set<string>();
  for (const alias of payload.aliases) {
    const clean = normalizeName(alias);
    if (!clean) return "Aliases can't be empty.";
    if (clean.length > 60) {
      return `Alias "${clean}" is too long — 60 characters at most.`;
    }
    const key = nameKey(clean);
    if (key === ownNameKey) {
      return `"${clean}" is already the exercise's name.`;
    }
    if (seenAliases.has(key)) return `duplicate alias ${clean}`;
    seenAliases.add(key);
  }

  if (payload.cues.length > MAX_CUES) return `Too many cues — ${MAX_CUES} at most.`;
  for (const cue of payload.cues) {
    if (cue.length > MAX_CUE_LENGTH) {
      return `Cue "${cue.slice(0, 24)}…" is too long — ${MAX_CUE_LENGTH} characters at most.`;
    }
  }

  if (payload.scores.length > MAX_SCORED_MUSCLES) {
    return `Too many muscles — ${MAX_SCORED_MUSCLES} at most.`;
  }
  const seenMuscles = new Set<string>();
  let primaries = 0;
  for (const row of payload.scores) {
    if (!isMuscleId(row.muscleId)) return `bad muscle id ${row.muscleId}`;
    if (seenMuscles.has(row.muscleId)) {
      return `duplicate muscle ${row.muscleId}`;
    }
    seenMuscles.add(row.muscleId);
    if (!ROLE_SCORES.has(row.score)) {
      return `bad score ${row.score} for ${row.muscleId} — use a role`;
    }
    if (row.score === scoreForRole("primary")) primaries += 1;
  }
  if (primaries > MAX_PRIMARY_MUSCLES) {
    return `At most ${MAX_PRIMARY_MUSCLES} primary muscles.`;
  }

  const seenModalities = new Set<string>();
  let defaults = 0;
  for (const variant of payload.modalities) {
    if (!isModalityId(variant.modalityId)) {
      return `bad modality id ${variant.modalityId}`;
    }
    if (seenModalities.has(variant.modalityId)) {
      return `duplicate modality ${variant.modalityId}`;
    }
    seenModalities.add(variant.modalityId);
    if (!isUnilateralMode(variant.defaultUnilateralMode)) {
      return `bad unilateral mode ${variant.defaultUnilateralMode}`;
    }
    for (const eq of variant.requiredEquipment) {
      if (!isEquipmentId(eq)) return `bad equipment id ${eq}`;
    }
    for (const role of variant.bandRoles) {
      if (!isBandRole(role)) return `bad band role ${role}`;
    }
    if (variant.bandRoles.length > 0 && variant.modalityId !== "band") {
      return "Band roles only apply to the band modality.";
    }
    if (
      variant.loadFactorOverride !== null &&
      !(variant.loadFactorOverride > 0 && variant.loadFactorOverride <= 3)
    ) {
      return "Load factor override must be between 0 and 3.";
    }
    if (variant.implements !== null && variant.implements !== 1 && variant.implements !== 2) {
      return `bad dumbbell count ${variant.implements}`;
    }
    if (
      (variant.implements !== null || variant.loadIncludesBodyweight) &&
      variant.modalityId !== "dumbbell"
    ) {
      return "Dumbbell count and +bodyweight only apply to the dumbbell modality.";
    }
    if (variant.isDefault) defaults += 1;
  }
  if (payload.modalities.length > 0 && defaults !== 1) {
    return "Exactly one variant must be the default.";
  }
  return null;
}

// ---------------------------------------------------------------------------
// HTTP API bodies (src/app/api/v1) — JSON shape checks only. They throw a
// readable Error on a wrong type, a missing field or an unknown key (a typo
// like "reps" must not silently do nothing); the domain rules above
// (routineExerciseProblem, exercisePayloadProblem, …) still run in the ops.
// ---------------------------------------------------------------------------

type JsonObject = Record<string, unknown>;

function jsonObject(value: unknown, what: string): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${what} must be a JSON object.`);
  }
  return value as JsonObject;
}

function onlyKeys(o: JsonObject, allowed: readonly string[], what: string): void {
  const extra = Object.keys(o).filter((k) => !allowed.includes(k));
  if (extra.length > 0) {
    throw new Error(`${what}: unknown field ${extra.join(", ")} (allowed: ${allowed.join(", ")}).`);
  }
}

type Kind = "string" | "number" | "boolean" | "string[]";

function ofKind(value: unknown, kind: Kind): boolean {
  if (kind === "string[]") return Array.isArray(value) && value.every((v) => typeof v === "string");
  if (kind === "number") return typeof value === "number" && Number.isFinite(value);
  return typeof value === kind;
}

/** Read `key` as `kind` (null allowed when `nullable`); absent → `fallback`,
 *  or an error when there is none. */
function read<T>(
  o: JsonObject,
  key: string,
  kind: Kind,
  what: string,
  opts: { nullable?: boolean; fallback?: T } = {},
): T {
  const value = o[key];
  if (value === undefined) {
    if ("fallback" in opts) return opts.fallback as T;
    throw new Error(`${what}: ${key} is required.`);
  }
  if (value === null && opts.nullable) return null as T;
  if (!ofKind(value, kind)) {
    throw new Error(`${what}: ${key} must be ${opts.nullable ? `a ${kind} or null` : `a ${kind}`}.`);
  }
  return value as T;
}

const ROW_FIELDS = [
  "exerciseId",
  "modalityId",
  "bandRole",
  "unilateralMode",
  "sets",
  "repMin",
  "repMax",
  "durationSeconds",
  "restSeconds",
  "targetRir",
  "supersetGroup",
  "notes",
  "conditioning",
] as const;
/** routineId/order/exerciseName are accepted (a GET row round-trips) but
 *  ignored: the route and the row's position decide the first two, and the
 *  name comes from the catalog. */
const ROW_KEYS: readonly string[] = [...ROW_FIELDS, "routineId", "order", "exerciseName"];

/** A partial row. Its `conditioning` is partial too: a PATCH of one bike
 *  target field must not clear the others (mergeConditioning). */
export type RoutineRowPatch = Partial<Omit<RoutineExercise, "routineId" | "order" | "conditioning">> & {
  conditioning?: Partial<ConditioningTarget> | null;
};

const CONDITIONING_KEYS = ["intervalScheme", "targetWatts", "targetRpm"] as const;

/** Only the conditioning keys that were sent (null = clear that field). */
function conditioningPatch(value: unknown, what: string): Partial<ConditioningTarget> | null {
  if (value === null) return null;
  const w = `${what}: conditioning`;
  const o = jsonObject(value, w);
  onlyKeys(o, CONDITIONING_KEYS, w);
  const patch: Partial<ConditioningTarget> = {};
  if (o.intervalScheme !== undefined) patch.intervalScheme = read(o, "intervalScheme", "string", w, { nullable: true });
  if (o.targetWatts !== undefined) patch.targetWatts = read(o, "targetWatts", "number", w, { nullable: true });
  if (o.targetRpm !== undefined) patch.targetRpm = read(o, "targetRpm", "number", w, { nullable: true });
  return patch;
}

/** A conditioning patch over the row's current target: null clears it, an
 *  object changes only the fields it names. */
export function mergeConditioning(
  current: ConditioningTarget | null,
  patch: Partial<ConditioningTarget> | null | undefined,
): ConditioningTarget | null {
  if (patch === undefined) return current;
  if (patch === null) return null;
  return {
    intervalScheme: null,
    targetWatts: null,
    targetRpm: null,
    ...current,
    ...patch,
  };
}

/** A partial routine row (PATCH /routines/:id/rows/:n, or the fields given
 *  for a new row). Only the keys present come back. */
export function parseRowPatch(value: unknown, what = "row"): RoutineRowPatch {
  const o = jsonObject(value, what);
  onlyKeys(o, ROW_KEYS, what);
  const patch: Record<string, unknown> = {};
  const spec: Record<(typeof ROW_FIELDS)[number], [Kind, boolean]> = {
    exerciseId: ["string", false],
    modalityId: ["string", false],
    bandRole: ["string", true],
    unilateralMode: ["string", false],
    sets: ["number", false],
    repMin: ["number", true],
    repMax: ["number", true],
    durationSeconds: ["number", true],
    restSeconds: ["number", false],
    targetRir: ["number", true],
    supersetGroup: ["string", true],
    notes: ["string", false],
    conditioning: ["string", true], // shape-checked below
  };
  for (const key of ROW_FIELDS) {
    if (o[key] === undefined) continue;
    if (key === "conditioning") {
      patch.conditioning = conditioningPatch(o.conditioning, what);
      continue;
    }
    const [kind, nullable] = spec[key];
    patch[key] = read(o, key, kind, what, { nullable });
  }
  return patch as RoutineRowPatch;
}

/** A whole routine row (PUT /routines/:id). exerciseId, modalityId, sets and
 *  restSeconds are required; the rest default like an empty editor row. */
export function parseRoutineRow(value: unknown, routineId: string, index: number): RoutineExercise {
  const what = `rows[${index}]`;
  const p = parseRowPatch(value, what);
  for (const key of ["exerciseId", "modalityId", "sets", "restSeconds"] as const) {
    if (p[key] === undefined) throw new Error(`${what}: ${key} is required.`);
  }
  return {
    routineId,
    order: index + 1,
    exerciseId: p.exerciseId!,
    modalityId: p.modalityId!,
    bandRole: p.bandRole ?? null,
    unilateralMode: p.unilateralMode ?? "bilateral",
    sets: p.sets!,
    repMin: p.repMin ?? null,
    repMax: p.repMax ?? null,
    durationSeconds: p.durationSeconds ?? null,
    restSeconds: p.restSeconds!,
    targetRir: p.targetRir ?? null,
    supersetGroup: p.supersetGroup ?? null,
    notes: p.notes ?? "",
    conditioning: mergeConditioning(null, p.conditioning),
  };
}

export type RoutineBody = { name?: string; notes?: string; rows?: RoutineExercise[] };

/** POST /routines (name required) and PUT /routines/:id (all three
 *  required — a PUT replaces the routine). */
export function parseRoutineBody(
  value: unknown,
  routineId: string,
  mode: "create" | "replace",
): RoutineBody {
  const o = jsonObject(value, "routine");
  onlyKeys(o, ["id", "name", "notes", "rows"], "routine");
  const required = mode === "replace";
  const name = read<string>(o, "name", "string", "routine");
  const notes = read<string>(o, "notes", "string", "routine", required ? {} : { fallback: "" });
  const rawRows = o.rows;
  if (rawRows === undefined && required) throw new Error("routine: rows is required.");
  if (rawRows !== undefined && !Array.isArray(rawRows)) throw new Error("routine: rows must be an array.");
  const rows = (rawRows ?? []).map((row, i) => parseRoutineRow(row, routineId, i));
  return { name, notes, rows };
}

/** POST /routines/:id/rows: `{ row, at? }` — `at` is the 1-based position
 *  the new row takes (default: the end). */
export function parseNewRowBody(value: unknown): { row: RoutineRowPatch; at: number | null } {
  const o = jsonObject(value, "body");
  onlyKeys(o, ["row", "at"], "body");
  const row = parseRowPatch(o.row, "row");
  if (!row.exerciseId || !row.modalityId) throw new Error("row: exerciseId and modalityId are required.");
  const at = read<number | null>(o, "at", "number", "body", { nullable: true, fallback: null });
  return { row, at };
}

/** PUT /exercises/:id — the editor's whole ExercisePayload (GET
 *  /exercises/:id returns the same shape; its scores must be role values,
 *  10/7/4/2, which hand-tuned seed scores aren't). */
export function parseExercisePayloadBody(value: unknown): ExercisePayload {
  const what = "exercise";
  const o = jsonObject(value, what);
  onlyKeys(
    o,
    ["id", "name", "aliases", "cues", "pattern", "metricType", "isCompound", "scores", "modalities"],
    what,
  );
  // A PUT replaces the exercise whole — a missing list would delete every
  // score or variant, so all four lists are required (send [] to clear).
  for (const key of ["scores", "modalities"] as const) {
    if (o[key] === undefined) throw new Error(`${what}: ${key} is required (a PUT replaces the whole exercise).`);
    if (!Array.isArray(o[key])) throw new Error(`${what}: ${key} must be an array.`);
  }
  const scores = o.scores as unknown[];
  const variants = o.modalities as unknown[];
  return {
    name: read(o, "name", "string", what),
    aliases: read(o, "aliases", "string[]", what),
    cues: read(o, "cues", "string[]", what),
    pattern: read(o, "pattern", "string", what),
    metricType: read(o, "metricType", "string", what),
    isCompound: read(o, "isCompound", "boolean", what),
    scores: scores.map((raw, i) => {
      const s = jsonObject(raw, `scores[${i}]`);
      onlyKeys(s, ["muscleId", "score", "exerciseId"], `scores[${i}]`);
      return {
        muscleId: read(s, "muscleId", "string", `scores[${i}]`),
        score: read(s, "score", "number", `scores[${i}]`),
      };
    }),
    modalities: variants.map((raw, i) => {
      const w = `modalities[${i}]`;
      const m = jsonObject(raw, w);
      onlyKeys(
        m,
        [
          "exerciseId",
          "modalityId",
          "isDefault",
          "bandRoles",
          "defaultUnilateralMode",
          "requiredEquipment",
          "pinRisk",
          "loadFactorOverride",
          "implements",
          "loadIncludesBodyweight",
          "notes",
        ],
        w,
      );
      return {
        modalityId: read(m, "modalityId", "string", w),
        isDefault: read(m, "isDefault", "boolean", w, { fallback: false }),
        bandRoles: read(m, "bandRoles", "string[]", w, { fallback: [] }),
        defaultUnilateralMode: read(m, "defaultUnilateralMode", "string", w, { fallback: "bilateral" }),
        requiredEquipment: read(m, "requiredEquipment", "string[]", w, { fallback: [] }),
        pinRisk: read(m, "pinRisk", "boolean", w, { fallback: false }),
        loadFactorOverride: read(m, "loadFactorOverride", "number", w, { nullable: true, fallback: null }),
        implements: read(m, "implements", "number", w, { nullable: true, fallback: null }),
        loadIncludesBodyweight: read(m, "loadIncludesBodyweight", "boolean", w, { fallback: false }),
        notes: read(m, "notes", "string", w, { fallback: "" }),
      };
    }),
  };
}

/** POST /exercises — the add card's basics. */
export function parseNewExerciseBody(value: unknown): {
  name: string;
  pattern: string;
  metricType: string;
  isCompound: boolean;
} {
  const o = jsonObject(value, "exercise");
  onlyKeys(o, ["name", "pattern", "metricType", "isCompound"], "exercise");
  return {
    name: read(o, "name", "string", "exercise"),
    pattern: read(o, "pattern", "string", "exercise"),
    metricType: read(o, "metricType", "string", "exercise", { fallback: "reps" }),
    isCompound: read(o, "isCompound", "boolean", "exercise", { fallback: false }),
  };
}

/** PATCH /programs/:id — either field; the route fills the other in. */
export function parseProgramInfoBody(value: unknown): { name?: string; notes?: string } {
  const o = jsonObject(value, "program");
  onlyKeys(o, ["name", "notes"], "program");
  return {
    name: read<string | undefined>(o, "name", "string", "program", { fallback: undefined }),
    notes: read<string | undefined>(o, "notes", "string", "program", { fallback: undefined }),
  };
}

/** A body with one required string field (`{ name }`, `{ routineId }`,
 *  `{ status }`). */
export function parseStringField(value: unknown, key: string, what: string): string {
  const o = jsonObject(value, what);
  onlyKeys(o, [key], what);
  return read<string>(o, key, "string", what);
}

/** POST /programs/:id/weeks — `{ copyFromWeek? }` (an empty body is fine). */
export function parseAddWeekBody(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  const o = jsonObject(value, "body");
  onlyKeys(o, ["copyFromWeek"], "body");
  return read<number | undefined>(o, "copyFromWeek", "number", "body", { fallback: undefined });
}

/** POST /assignments. */
export function parseAssignmentBody(value: unknown): {
  programId: string;
  clientId: string;
  startDate: string;
} {
  const o = jsonObject(value, "assignment");
  onlyKeys(o, ["programId", "clientId", "startDate"], "assignment");
  return {
    programId: read(o, "programId", "string", "assignment"),
    clientId: read(o, "clientId", "string", "assignment"),
    startDate: read(o, "startDate", "string", "assignment"),
  };
}

/** A path segment that must be a positive integer (week, day, row). */
export function parsePositiveInt(value: string, what: string): number {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < 1) {
    throw new Error(`${what} must be a positive whole number, got "${value}".`);
  }
  return n;
}

/** GET /api/v1/mirror's query string: nothing, or `?test=1` to include the
 *  e2e suite's throwaway people. Anything else is a typo worth an error. */
export function parseMirrorQuery(query: URLSearchParams): { includeTest: boolean } {
  const extra = [...query.keys()].filter((k) => k !== "test");
  if (extra.length > 0) {
    throw new Error(`mirror: unknown query parameter ${extra.join(", ")} (allowed: test).`);
  }
  const test = query.get("test");
  if (test !== null && test !== "1") throw new Error(`mirror: test must be 1, got "${test}".`);
  return { includeTest: test === "1" };
}
