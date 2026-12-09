import "server-only";
import { connection } from "next/server";
import { clients as seedClients } from "../data/clients";
import { exerciseModalities as seedExerciseModalities, exercises as seedExercises } from "../data/exercises";
import { groupBy, variantKey } from "../exercise-catalog";
import { mirrorSince, type MirrorSource } from "../mirror";
import type { RoutineExercise, Session, SetLog } from "../types";
import { supabase } from "./client";
import { isMissingTable } from "./guards";
import {
  rowToClient,
  rowToExercise,
  rowToExerciseModality,
  rowToRoutine,
  rowToRoutineExercise,
  rowToSession,
  rowToSetLog,
  type ClientRow,
  type ExerciseModalityRow,
  type ExerciseRow,
  type RoutineExerciseRow,
  type RoutineRow,
  type SessionRow,
  type SetLogRow,
} from "./mappers";

/**
 * The one read that does NOT go through the request snapshot (snapshot.ts).
 * The wall mirror polls GET /api/v1/mirror every couple of seconds for as
 * long as someone trains; loadGymData fetches all 17 tables whole, which is
 * right for a page and far too much for that. This fetches the running
 * sessions of the last MIRROR_DAYS days and only the rows they reference:
 * one small query when nothing is running, three or four short rounds when
 * something is.
 *
 * Everything it returns still flows through the pure view (mirrorBoard), so
 * the query layer stays synchronous and the view is tested against the seed.
 */

const EMPTY: MirrorSource = {
  sessions: [],
  setsBySession: new Map(),
  clientById: new Map(),
  routineById: new Map(),
  exercisesByRoutine: new Map(),
  exerciseById: new Map(),
  exercises: [],
  exerciseMuscleScores: [],
  exerciseModalities: [],
};

/** Rows of `table` whose `column` is one of `values`. Null when the table
 *  doesn't exist yet (its migration hasn't run). Well under PostgREST's
 *  1000-row cap: a week's running sessions reference a few dozen rows. */
async function rowsIn<R>(
  table: string,
  column: string,
  values: readonly string[],
  orderBy: readonly string[],
  columns = "*",
): Promise<R[] | null> {
  if (values.length === 0) return [];
  let query = supabase.from(table).select(columns).in(column, values);
  for (const by of orderBy) query = query.order(by);
  const { data, error } = await query;
  if (isMissingTable(error)) return null;
  if (error) throw new Error(`loading ${table}: ${error.message}`);
  return (data ?? []) as R[];
}

const unique = (values: readonly (string | null)[]): string[] => [
  ...new Set(values.filter((v): v is string => v !== null)),
];

/** Exercises done in a session that its own routine doesn't prescribe —
 *  where an added finisher would show. Warm-ups don't count (the bike
 *  warm-up must not look like an Echo Bike finisher). */
function strayExerciseIds(
  sessions: readonly Session[],
  setLogs: readonly SetLog[],
  routineRows: readonly RoutineExercise[],
): string[] {
  const prescribed = new Set(routineRows.map((rx) => `${rx.routineId}|${variantKey(rx.exerciseId, rx.modalityId)}`));
  const routineOf = new Map(sessions.map((s) => [s.id, s.routineId]));
  return unique(
    setLogs
      .filter((set) => !set.isWarmup)
      .filter((set) => !prescribed.has(`${routineOf.get(set.sessionId)}|${variantKey(set.exerciseId, set.modalityId)}`))
      .map((set) => set.exerciseId),
  );
}

export async function loadMirrorSource(today: string): Promise<MirrorSource> {
  // Request-time only, as in loadGymData: the data mutates.
  await connection();

  const running = await supabase
    .from("sessions")
    .select("*")
    .eq("status", "planned")
    .gte("date", mirrorSince(today))
    .lte("date", today)
    .order("id");
  // No sessions table yet: the app is serving the seed, and nobody trains.
  if (isMissingTable(running.error)) return EMPTY;
  if (running.error) throw new Error(`loading sessions: ${running.error.message}`);
  const sessions = ((running.data ?? []) as SessionRow[]).map(rowToSession);
  if (sessions.length === 0) return EMPTY;

  const routineIds = unique(sessions.map((s) => s.routineId));
  const [setRows, clientRows, routineRows, rxRows] = await Promise.all([
    rowsIn<SetLogRow>("set_logs", "session_id", sessions.map((s) => s.id), ["session_id", "position", "id"]),
    rowsIn<ClientRow>("clients", "id", unique(sessions.map((s) => s.clientId)), ["id"]),
    rowsIn<RoutineRow>("routines", "id", routineIds, ["id"]),
    rowsIn<RoutineExerciseRow>("routine_exercises", "routine_id", routineIds, ["routine_id", "sort_order"]),
  ]);
  const setLogs = (setRows ?? []).map(rowToSetLog);
  const rxs = (rxRows ?? []).map(rowToRoutineExercise);
  const routines = (routineRows ?? []).map(rowToRoutine);

  // Names, cues and catalog variants (how many dumbbells a rep moves) for
  // what is actually in the sessions — a set swapped or added on the iPad
  // needn't be in the routine. And the routines that hold an exercise no
  // session's own routine prescribes: the candidates for an added finisher.
  const exerciseIds = unique(setLogs.map((s) => s.exerciseId));
  const stray = strayExerciseIds(sessions, setLogs, rxs);
  const [exerciseRows, variantRows, candidateRows] = await Promise.all([
    rowsIn<ExerciseRow>("exercises", "id", exerciseIds, ["id"]),
    rowsIn<ExerciseModalityRow>("exercise_modalities", "exercise_id", exerciseIds, ["exercise_id", "modality_id"]),
    rowsIn<{ routine_id: string }>("routine_exercises", "exercise_id", stray, ["routine_id"], "routine_id"),
  ]);
  const candidates = unique((candidateRows ?? []).map((r) => r.routine_id)).filter((id) => !routineIds.includes(id));
  const [finisherRoutineRows, finisherRxRows] = await Promise.all([
    rowsIn<RoutineRow>("routines", "id", candidates, ["id"]),
    rowsIn<RoutineExerciseRow>("routine_exercises", "routine_id", candidates, ["routine_id", "sort_order"]),
  ]);
  routines.push(...(finisherRoutineRows ?? []).map(rowToRoutine));
  rxs.push(...(finisherRxRows ?? []).map(rowToRoutineExercise));

  // Same fallbacks as the snapshot: a missing clients table reads the
  // TypeScript seed, and so does the catalog while its tables are missing.
  const clients = clientRows === null ? seedClients : clientRows.map(rowToClient);
  const catalogMissing = exerciseRows === null || variantRows === null;
  const exercises = catalogMissing ? seedExercises : exerciseRows.map(rowToExercise);
  const exerciseModalities = catalogMissing ? seedExerciseModalities : variantRows.map(rowToExerciseModality);

  return {
    sessions,
    setsBySession: groupBy(setLogs, (s) => s.sessionId),
    clientById: new Map(clients.map((c) => [c.id, c])),
    routineById: new Map(routines.map((r) => [r.id, r])),
    exercisesByRoutine: groupBy(rxs, (r) => r.routineId),
    exerciseById: new Map(exercises.map((e) => [e.id, e])),
    exercises,
    // Muscle scores aren't drawn on the wall; the catalog type wants them.
    exerciseMuscleScores: [],
    exerciseModalities,
  };
}
