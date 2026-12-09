import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { clients as seedClients } from "../data/clients";
import {
  exerciseModalities as seedExerciseModalities,
  exerciseMuscleScores as seedExerciseMuscleScores,
  exercises as seedExercises,
} from "../data/exercises";
import { seedSnapshot } from "../data/seed-snapshot";
import { buildGymData, type GymData } from "../gym-data";
import { supabase } from "./client";
import { isMissingTable } from "./guards";
import { fetchAllPages } from "./paging";
import {
  rowToAssignment,
  rowToBpReading,
  rowToClient,
  rowToExercise,
  rowToExerciseModality,
  rowToExerciseMuscleScore,
  rowToFood,
  rowToFoodLog,
  rowToProgram,
  rowToProgramDay,
  rowToRoutine,
  rowToRoutineExercise,
  rowToRun,
  rowToSession,
  rowToSetLog,
  rowToWalk,
  rowToWeighIn,
} from "./mappers";

/** A table that doesn't exist yet — its migration hasn't run. */
class TablesMissingError extends Error {}

/** For tables with their own fallback tier: missing table → null, so the
 *  caller can serve the TypeScript seed instead of failing the snapshot. */
function nullIfMissing(e: unknown): null {
  if (e instanceof TablesMissingError) return null;
  throw e;
}

/** `orderBy` must end on a unique key (the id or the full composite PK) so
 *  pages are stable — see fetchAllPages. The first page also asks for the
 *  row count, which is what lets the rest be read at once. */
async function fetchAll(table: string, orderBy: readonly string[]) {
  return fetchAllPages(async (from, to, withTotal) => {
    let query = supabase.from(table).select("*", withTotal ? { count: "exact" } : undefined);
    for (const column of orderBy) query = query.order(column);
    const { data, error, count } = await query.range(from, to);
    if (isMissingTable(error)) throw new TablesMissingError(`table ${table} missing`);
    if (error) throw new Error(`loading ${table}: ${error.message}`);
    return { rows: data, total: count };
  });
}

/** Map a fallback-tier table's rows, or serve `fallback` while the table is
 *  missing (null from nullIfMissing). */
function mapOr<R, T>(rows: R[] | null, map: (row: R) => T, fallback: readonly T[]): readonly T[] {
  return rows === null ? fallback : rows.map(map);
}

/**
 * One round of parallel fetches per request. `cache()` memoizes within a
 * request only, so a page and every nested server component share a single
 * consistent snapshot and nothing survives across requests. The dataset is
 * small enough to fetch whole (paged past PostgREST's row cap); that is what
 * keeps the entire query layer synchronous.
 */
export const loadGymData = cache(async (): Promise<GymData> => {
  // Request-time only: the data mutates, so no page reading it may prerender.
  // (supabase-js would otherwise swallow Next's dynamic-usage sentinel error
  // during build-time prerendering and fail the build.)
  await connection();
  try {
    const [
      clientRows,
      routines,
      routineExercises,
      programs,
      programDays,
      assignments,
      sessions,
      setLogs,
      weighIns,
      foodRows,
      foodLogRows,
      exerciseRows,
      scoreRows,
      modalityRows,
      runRows,
      walkRows,
      bpRows,
    ] = await Promise.all([
      // Clients get their own fallback: null means the clients table doesn't
      // exist yet (schema.sql not applied), and the TS seed roster serves
      // read-only.
      fetchAll("clients", ["first_name", "id"]).catch(nullIfMissing),
      fetchAll("routines", ["id"]),
      fetchAll("routine_exercises", ["routine_id", "sort_order"]),
      fetchAll("programs", ["id"]),
      fetchAll("program_days", ["program_id", "week", "day_of_week"]),
      fetchAll("assignments", ["id"]),
      fetchAll("sessions", ["date", "id"]),
      fetchAll("set_logs", ["session_id", "position", "id"]),
      fetchAll("weigh_ins", ["client_id", "date", "id"]),
      // Nutrition tables get their own fallback too: null means they don't
      // exist yet — the rest of the app keeps working and the Tracking tab
      // shows a setup note.
      fetchAll("foods", ["name", "id"]).catch(nullIfMissing),
      fetchAll("food_logs", ["client_id", "date", "id"]).catch(nullIfMissing),
      // Exercise catalog: null means those tables don't exist yet — the
      // catalog serves read-only from the TS seed and /exercises shows a note.
      fetchAll("exercises", ["name", "id"]).catch(nullIfMissing),
      fetchAll("exercise_muscle_scores", ["exercise_id", "muscle_id"]).catch(nullIfMissing),
      fetchAll("exercise_modalities", ["exercise_id", "modality_id"]).catch(nullIfMissing),
      // Runs: null until the runs migration has run — Home shows a note.
      fetchAll("runs", ["client_id", "date", "id"]).catch(nullIfMissing),
      // Walks and blood pressure: null until their 2026-12-08 migrations run —
      // the Cardio and Log tabs show a note in their place.
      fetchAll("walks", ["client_id", "date", "id"]).catch(nullIfMissing),
      fetchAll("bp_readings", ["client_id", "date", "id"]).catch(nullIfMissing),
    ]);

    // The three catalog tables fall back as a unit — never mix database
    // exercises with seed scores; a half-applied migration reads as "seed".
    const exercisesMissing =
      exerciseRows === null || scoreRows === null || modalityRows === null;

    return buildGymData({
      source: "database",
      clientsSource: clientRows === null ? "seed" : "database",
      clients: mapOr(clientRows, rowToClient, seedClients),
      routines: routines.map(rowToRoutine),
      routineExercises: routineExercises.map(rowToRoutineExercise),
      programs: programs.map(rowToProgram),
      programDays: programDays.map(rowToProgramDay),
      assignments: assignments.map(rowToAssignment),
      sessions: sessions.map(rowToSession),
      setLogs: setLogs.map(rowToSetLog),
      weighIns: weighIns.map(rowToWeighIn),
      nutritionSource: foodRows === null || foodLogRows === null ? "missing" : "database",
      foods: mapOr(foodRows, rowToFood, []),
      foodLogs: mapOr(foodLogRows, rowToFoodLog, []),
      runsSource: runRows === null ? "missing" : "database",
      runs: mapOr(runRows, rowToRun, []),
      walksSource: walkRows === null ? "missing" : "database",
      walks: mapOr(walkRows, rowToWalk, []),
      bpSource: bpRows === null ? "missing" : "database",
      bpReadings: mapOr(bpRows, rowToBpReading, []),
      exercisesSource: exercisesMissing ? "seed" : "database",
      exercises: mapOr(exercisesMissing ? null : exerciseRows, rowToExercise, seedExercises),
      exerciseMuscleScores: mapOr(
        exercisesMissing ? null : scoreRows,
        rowToExerciseMuscleScore,
        seedExerciseMuscleScores,
      ),
      exerciseModalities: mapOr(
        exercisesMissing ? null : modalityRows,
        rowToExerciseModality,
        seedExerciseModalities,
      ),
    });
  } catch (error) {
    // Bootstrap fallback ONLY for "the migration hasn't run yet": the app
    // works read-only off the TypeScript seed and the UI shows a setup banner
    // (GymData.source === "seed"). Any other database error still throws —
    // falling back would silently mask real outages.
    if (error instanceof TablesMissingError) return seedSnapshot();
    throw error;
  }
});
