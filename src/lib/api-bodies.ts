import type { ConditioningTarget, RoutineExercise } from "./types";
import type { ExercisePayload } from "./validate";

// ---------------------------------------------------------------------------
// HTTP API bodies (src/app/api/v1) — JSON shape checks only. They throw a
// readable Error on a wrong type, a missing field or an unknown key (a typo
// like "reps" must not silently do nothing); the domain rules in
// validate.ts (routineExerciseProblem, exercisePayloadProblem, …) still run
// in the ops.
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
