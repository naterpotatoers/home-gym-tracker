"use server";

import { redirect } from "next/navigation";
import {
  builtInDriftFromRows,
  builtInRoutineRows,
  builtInRoutines,
  builtInRowsFor,
} from "../built-in-routines";
import { formSafely, safely, type ActionResult } from "../action-result";
import { builtCoreRoutineId, coreMoveOptions, coreRows, parseCoreBuild } from "../core-builder";
import { loadGymData } from "../db/snapshot";
import { supabase } from "../db/client";
import { rowToRoutine, rowToRoutineExercise } from "../db/mappers";
import type { FormResult } from "../form-result";
import { errorMessage } from "../format";
import * as ops from "../ops/routines";
import type { RoutineExercise } from "../types";
import { revalidateAll, run } from "./_helpers";
import { assertExerciseIds } from "../db/guards";
import { formText } from "../forms";

// Every action here returns its failure (action-result.ts): a thrown
// message never reaches a production browser.

export async function createRoutine(formData: FormData): Promise<FormResult> {
  return formSafely(async () => {
    const id = await ops.createRoutine(formText(formData, "name"));
    revalidateAll();
    redirect(`/routines/${id}`);
  });
}

export async function saveRoutine(
  routineId: string,
  meta: { name: string; notes: string },
  rows: readonly RoutineExercise[],
): Promise<ActionResult> {
  return safely(async () => {
    await ops.saveRoutine(routineId, meta, rows);
    revalidateAll();
  });
}

/**
 * Save a person's core finisher build: the picked moves (menu moves only —
 * the rows are rebuilt here from the menu, never taken from the browser)
 * at an intensity. Returns the build's routine id and its rows, which the
 * live session appends (or the launcher starts).
 */
export async function buildCoreWorkout(
  clientId: string,
  intensity: string,
  moves: readonly { exerciseId: string; modalityId: string }[],
): Promise<ActionResult<{ routineId: string; prescriptions: RoutineExercise[] }>> {
  return safely(async () => {
    const data = await loadGymData();
    const build = parseCoreBuild(intensity, moves, coreMoveOptions(data));
    const rows = coreRows(builtCoreRoutineId(clientId), build.picks, build.intensity);
    const routineId = await ops.saveBuiltCore(clientId, build.intensity, rows);
    revalidateAll();
    return { routineId, prescriptions: rows };
  });
}

export async function duplicateRoutine(routineId: string): Promise<ActionResult> {
  return safely(async () => {
    const id = await ops.duplicateRoutine(routineId);
    revalidateAll();
    redirect(`/routines/${id}`);
  });
}

/** The built-in finishers' current live state — only their own routines
 *  and rows, shaped for builtInRoutineDrift. */
async function liveBuiltIns(label: string) {
  const ids = builtInRoutines.map((r) => r.id);
  const [routines, rows] = await Promise.all([
    run(label, supabase.from("routines").select("*").in("id", ids)),
    run(label, supabase.from("routine_exercises").select("*").in("routine_id", ids)),
  ]);
  return builtInDriftFromRows((routines ?? []).map(rowToRoutine), (rows ?? []).map(rowToRoutineExercise));
}

async function assertBuiltInExercises(): Promise<void> {
  try {
    await assertExerciseIds(builtInRoutineRows.map((row) => row.exerciseId));
  } catch (e) {
    throw new Error(
      `${errorMessage(e, "unknown exercise")} — the built-in finishers reference the ` +
        "newest catalog exercises; import/re-import the seed catalog at /exercises first.",
    );
  }
}

/**
 * Add the built-in Care and Core finishers (src/lib/data/care-routines.ts,
 * core-routines.ts) the live DB doesn't have yet. Add-only: a routine whose
 * id exists is left alone here — updateBuiltInRoutines is the explicit
 * overwrite. (Deliberately NOT a row-level ignoreDuplicates upsert: the row
 * PK is (routine_id, sort_order) and saveRoutine renumbers, so stale seed
 * rows could interleave into an edited routine.)
 */
export async function addBuiltInRoutines(): Promise<FormResult> {
  return formSafely(async () => {
    await assertBuiltInExercises();
    const { missing } = await liveBuiltIns("adding built-in finishers");
    for (const routine of missing) {
      await ops.writeRoutine("adding built-in finishers", routine, builtInRowsFor(routine.id), true);
    }
    if (missing.length > 0) revalidateAll();
    return null;
  });
}

/**
 * Overwrite built-in finishers that drifted from the shipped version (an
 * older seed, or hand edits) with the current rows — name, notes and every
 * row, each routine one all-or-nothing save_routine. The /programs button
 * confirms first, since edits to built-ins are lost.
 */
export async function updateBuiltInRoutines(): Promise<FormResult> {
  return formSafely(async () => {
    await assertBuiltInExercises();
    const { changed } = await liveBuiltIns("updating built-in finishers");
    for (const routine of changed) {
      await ops.writeRoutine("updating built-in finishers", routine, builtInRowsFor(routine.id), false);
    }
    if (changed.length > 0) revalidateAll();
    return null;
  });
}

export async function deleteRoutine(routineId: string): Promise<ActionResult> {
  return safely(async () => {
    await ops.deleteRoutine(routineId);
    revalidateAll();
    redirect("/programs");
  });
}
