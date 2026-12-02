import "server-only";
import { connection } from "next/server";
import { clients as seedClients } from "../data/clients";
import { exercises as seedExercises } from "../data/exercises";
import { groupBy } from "../exercise-catalog";
import type { MirrorSource } from "../mirror";
import { supabase } from "./client";
import { isMissingTable } from "./guards";
import {
  rowToClient,
  rowToExercise,
  rowToRoutine,
  rowToRoutineExercise,
  rowToSession,
  rowToSetLog,
  type ClientRow,
  type ExerciseRow,
  type RoutineExerciseRow,
  type RoutineRow,
  type SessionRow,
  type SetLogRow,
} from "./mappers";

/**
 * The one read that does NOT go through the request snapshot (snapshot.ts).
 * The wall mirror polls GET /api/v1/mirror every couple of seconds for as
 * long as someone trains; loadGymData fetches all 15 tables whole, which is
 * right for a page and far too much for that. This fetches today's running
 * sessions and only the rows they reference — one small query when nobody
 * trains, three short rounds when someone does.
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
};

/** Rows of `table` whose `column` is one of `values`. Null when the table
 *  doesn't exist yet (its migration hasn't run). Well under PostgREST's
 *  1000-row cap: one day's running sessions reference a few dozen rows. */
async function rowsIn<R>(
  table: string,
  column: string,
  values: readonly string[],
  orderBy: readonly string[],
): Promise<R[] | null> {
  if (values.length === 0) return [];
  let query = supabase.from(table).select("*").in(column, values);
  for (const by of orderBy) query = query.order(by);
  const { data, error } = await query;
  if (isMissingTable(error)) return null;
  if (error) throw new Error(`loading ${table}: ${error.message}`);
  return (data ?? []) as R[];
}

const unique = (values: readonly (string | null)[]): string[] => [
  ...new Set(values.filter((v): v is string => v !== null)),
];

export async function loadMirrorSource(today: string): Promise<MirrorSource> {
  // Request-time only, as in loadGymData: the data mutates.
  await connection();

  const running = await supabase
    .from("sessions")
    .select("*")
    .eq("status", "planned")
    .eq("date", today)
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

  // Names and cues for what is actually in the sessions — a set swapped or
  // added on the iPad needn't be in the routine.
  const exerciseRows = await rowsIn<ExerciseRow>("exercises", "id", unique(setLogs.map((s) => s.exerciseId)), ["id"]);

  // Same fallbacks as the snapshot: a missing clients or exercises table
  // reads from the TypeScript seed.
  const clients = clientRows === null ? seedClients : clientRows.map(rowToClient);
  const exercises = exerciseRows === null ? seedExercises : exerciseRows.map(rowToExercise);

  return {
    sessions,
    setsBySession: groupBy(setLogs, (s) => s.sessionId),
    clientById: new Map(clients.map((c) => [c.id, c])),
    routineById: new Map((routineRows ?? []).map(rowToRoutine).map((r) => [r.id, r])),
    exercisesByRoutine: groupBy((rxRows ?? []).map(rowToRoutineExercise), (r) => r.routineId),
    exerciseById: new Map(exercises.map((e) => [e.id, e])),
  };
}
