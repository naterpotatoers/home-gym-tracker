import "server-only";
import { clients as seedClients } from "../data/clients";
import { exerciseModalities as seedVariants, exercises as seedExercises } from "../data/exercises";
import { supabase } from "./client";

/**
 * Write-time existence checks for the open-string ids (clients and exercises
 * are DB rows, not compile-time unions). Deliberately NOT in a "use server"
 * file: every export there becomes a public endpoint, and these are internal
 * guards the actions call, not actions.
 */

/** PostgREST's "relation does not exist" — a table whose migration hasn't run
 *  yet. The one spelling of the check behind every seed/missing fallback. */
export function isMissingTable(error: { code?: string } | null | undefined): boolean {
  return error?.code === "PGRST205";
}

/** A column whose migration hasn't run yet: PostgREST's "not in the schema
 *  cache" on a write (PGRST204), Postgres' "column does not exist" on a
 *  select (42703). */
export function isMissingColumn(error: { code?: string } | null | undefined): boolean {
  return error?.code === "PGRST204" || error?.code === "42703";
}

/** Verify a client id exists before writing. Falls back to the TS seed
 *  roster while the clients table doesn't exist, mirroring the read side. */
export async function assertClientId(id: string): Promise<void> {
  const { data, error } = await supabase
    .from("clients")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (isMissingTable(error)) {
    if (!seedClients.some((c) => c.id === id)) throw new Error(`bad client id ${id}`);
    return;
  }
  if (error) throw new Error(`checking client: ${error.message}`);
  if (!data) throw new Error(`bad client id ${id}`);
}

/** Verify exercise ids exist before writing — one query for N ids. Same seed
 *  fallback while the exercise tables don't exist yet. */
export async function assertExerciseIds(ids: Iterable<string>): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const { data, error } = await supabase.from("exercises").select("id").in("id", unique);
  let found: Set<string>;
  if (isMissingTable(error)) {
    found = new Set(seedExercises.map((e) => e.id));
  } else if (error) {
    throw new Error(`checking exercises: ${error.message}`);
  } else {
    found = new Set((data ?? []).map((row) => row.id as string));
  }
  for (const id of unique) {
    if (!found.has(id)) throw new Error(`bad exercise id ${id}`);
  }
}

/** Verify each exercise × implement pair is a real catalog variant — the
 *  routine_exercises table has no FK to exercise_modalities, so a forged
 *  pair (bench press on ankle weights) would otherwise save. One query; same
 *  seed fallback. */
export async function assertVariants(
  pairs: Iterable<{ exerciseId: string; modalityId: string }>,
): Promise<void> {
  const list = [...pairs];
  if (list.length === 0) return;
  const ids = [...new Set(list.map((p) => p.exerciseId))];
  const { data, error } = await supabase
    .from("exercise_modalities")
    .select("exercise_id, modality_id")
    .in("exercise_id", ids);
  let found: Set<string>;
  if (isMissingTable(error)) {
    found = new Set(seedVariants.map((v) => `${v.exerciseId}|${v.modalityId}`));
  } else if (error) {
    throw new Error(`checking variants: ${error.message}`);
  } else {
    found = new Set((data ?? []).map((row) => `${row.exercise_id}|${row.modality_id}`));
  }
  for (const { exerciseId, modalityId } of list) {
    if (!found.has(`${exerciseId}|${modalityId}`)) {
      throw new Error(`${exerciseId} has no ${modalityId} variant.`);
    }
  }
}
