import "server-only";
import { assertNoRefs, rpc, run, runMatched } from "../actions/_helpers";
import { exerciseModalities as seedVariants, exercises as seedExercises } from "../data/exercises";
import { builtCoreName, builtCoreRoutineId, type CoreIntensity } from "../core-builder";
import { supabase } from "../db/client";
import { assertClientId, assertExerciseIds, assertVariants, isMissingTable } from "../db/guards";
import {
  routineExerciseToRow,
  routineToRow,
  rowToExercise,
  rowToExerciseModality,
  rowToRoutine,
  rowToRoutineExercise,
} from "../db/mappers";
import { slugId } from "../ids";
import type { RowVariant } from "../api-model";
import { leadWithMostSets } from "../session-labels";
import type { Routine, RoutineExercise } from "../types";
import { routineExerciseProblem } from "../validate";

/**
 * Routine writes shared by the server actions (src/lib/actions/routines.ts)
 * and the /api/v1 route handlers. Server-only and deliberately NOT a
 * "use server" file: these never revalidate or redirect — each front door
 * does that itself — and return the id they touched.
 */

/** New routine — empty, or with rows (validated, one save_routine). */
export async function createRoutine(
  name: string,
  notes = "",
  rows: readonly RoutineExercise[] = [],
): Promise<string> {
  const clean = name.trim();
  if (!clean) throw new Error("Routine needs a name.");
  const id = slugId("r", clean);
  if (rows.length === 0) {
    await run("creating routine", supabase.from("routines").insert(routineToRow({ id, name: clean, notes })));
    return id;
  }
  await assertRows(rows);
  await assertVariants(rows);
  await writeRoutine("creating routine", { id, name: clean, notes }, rows, true);
  return id;
}

/** Whole-routine save: meta update plus the full prescription list, in one
 *  transaction. An UPDATE of the routine, never an upsert — a debounced save
 *  landing after the routine was deleted must fail, not resurrect it.
 *
 *  `checkNewVariants` (the API's PUT): every exercise × implement pair the
 *  routine doesn't already have must be a real catalog variant. Pairs it
 *  already has are let through, so a row whose variant was later removed
 *  doesn't block every save. The editor skips this — its picker only offers
 *  real variants, and autosave stays one round trip lighter. */
export async function saveRoutine(
  routineId: string,
  meta: { name: string; notes: string },
  rows: readonly RoutineExercise[],
  { checkNewVariants = false }: { checkNewVariants?: boolean } = {},
): Promise<string> {
  if (!meta.name.trim()) throw new Error("Routine needs a name.");
  await assertRows(rows);
  if (checkNewVariants) {
    const { rows: current } = await readRoutine(routineId);
    const known = new Set(current.map((r) => `${r.exerciseId}|${r.modalityId}`));
    await assertVariants(rows.filter((r) => !known.has(`${r.exerciseId}|${r.modalityId}`)));
  }
  await writeRoutine("saving routine", { id: routineId, name: meta.name.trim(), notes: meta.notes }, rows);
  return routineId;
}

/**
 * A person's core build (core-builder.ts): their one `_built_core` routine,
 * created on the first build and overwritten after. `rows` come from
 * coreRows on the server, never from the browser. Refused while a workout
 * started from the build is still open — its runner reads the routine's
 * rows for supersets and rest, so they must not change under it.
 */
export async function saveBuiltCore(
  clientId: string,
  intensity: CoreIntensity,
  rows: readonly RoutineExercise[],
): Promise<string> {
  await assertClientId(clientId);
  const id = builtCoreRoutineId(clientId);
  const [existing, open] = await Promise.all([
    run("saving core build", supabase.from("routines").select("id").eq("id", id)),
    run(
      "saving core build",
      supabase.from("sessions").select("id").eq("routine_id", id).eq("status", "planned").limit(1),
    ),
  ]);
  if ((open ?? []).length > 0) {
    throw new Error("Finish or discard the open core workout first — it runs from the last build.");
  }
  await assertRows(rows);
  const routine = { id, name: builtCoreName(intensity), notes: "Built with the core finisher builder." };
  await writeRoutine("saving core build", routine, rows, (existing ?? []).length === 0);
  return id;
}

async function assertRows(rows: readonly RoutineExercise[]): Promise<void> {
  await assertExerciseIds(rows.map((row) => row.exerciseId));
  rows.forEach((row, index) => {
    const problem = routineExerciseProblem(row);
    if (problem) throw new Error(`Row ${index + 1}: ${problem}`);
  });
}

/** The routine row plus its prescriptions (renumbered 1..n) as one RPC;
 *  `create` inserts the routine instead of updating it. Every routine write
 *  comes through here, so each superset is stored led by its member with the
 *  most sets (leadWithMostSets). */
export async function writeRoutine(
  label: string,
  routine: Routine,
  rows: readonly RoutineExercise[],
  create = false,
): Promise<void> {
  await rpc(label, "save_routine", {
    p_routine: routineToRow(routine),
    p_rows: leadWithMostSets(rows).map((row, index) =>
      routineExerciseToRow({ ...row, routineId: routine.id, order: index + 1 }),
    ),
    p_create: create,
  });
}

/** One routine and its rows straight from the DB (not the page snapshot), so
 *  a read-modify-write sees the latest save. Throws "… not found". */
export async function readRoutine(
  routineId: string,
): Promise<{ routine: Routine; rows: RoutineExercise[] }> {
  const [routines, rows] = await Promise.all([
    run("reading routine", supabase.from("routines").select("*").eq("id", routineId)),
    run(
      "reading routine",
      supabase.from("routine_exercises").select("*").eq("routine_id", routineId).order("sort_order"),
    ),
  ]);
  const routine = routines?.[0];
  if (!routine) throw new Error(`Routine ${routineId} not found.`);
  return { routine: rowToRoutine(routine), rows: (rows ?? []).map(rowToRoutineExercise) };
}

/** The catalog facts a row edit needs about one exercise × implement (its
 *  defaults), or null when that variant doesn't exist. Falls back to the
 *  seed catalog while the catalog tables don't exist, like the reads. */
export async function readRowVariant(
  exerciseId: string,
  modalityId: string,
): Promise<RowVariant | null> {
  const [exercises, variants] = await Promise.all([
    supabase.from("exercises").select("*").eq("id", exerciseId),
    supabase
      .from("exercise_modalities")
      .select("*")
      .eq("exercise_id", exerciseId)
      .eq("modality_id", modalityId),
  ]);
  if (isMissingTable(exercises.error) || isMissingTable(variants.error)) {
    const exercise = seedExercises.find((e) => e.id === exerciseId);
    const variant = seedVariants.find((v) => v.exerciseId === exerciseId && v.modalityId === modalityId);
    if (!exercise || !variant) return null;
    return { exerciseModality: variant, pattern: exercise.pattern, metricType: exercise.metricType };
  }
  const error = exercises.error ?? variants.error;
  if (error) throw new Error(`reading exercise: ${error.message}`);
  const exercise = exercises.data?.[0];
  const variant = variants.data?.[0];
  if (!exercise || !variant) return null;
  const { pattern, metricType } = rowToExercise(exercise);
  return { exerciseModality: rowToExerciseModality(variant), pattern, metricType };
}

/** Copy a routine and its prescriptions — "Upper B" is usually "Upper A with
 *  two swaps", so starting from a copy beats rebuilding six rows by hand. */
export async function duplicateRoutine(routineId: string): Promise<string> {
  const { routine, rows } = await readRoutine(routineId);
  const name = `${routine.name} (copy)`;
  const copy = { ...routine, id: slugId("r", name), name };
  await writeRoutine("duplicating routine", copy, rows, true);
  return copy.id;
}

export async function deleteRoutine(routineId: string): Promise<string> {
  await assertNoRefs(
    "program_days",
    "routine_id",
    routineId,
    "Routine is scheduled in a program — remove it there first.",
  );
  await assertNoRefs(
    "sessions",
    "routine_id",
    routineId,
    "Routine has logged workouts — those keep pointing at it, so it can't be deleted.",
  );
  // runMatched: an id that isn't there is "not found" (404 from the API),
  // not a delete that quietly did nothing.
  await runMatched(
    "deleting routine",
    supabase.from("routines").delete().eq("id", routineId).select("id"),
  );
  return routineId;
}
