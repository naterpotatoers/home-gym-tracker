import type { GymData } from "./gym-data";
import type { Variant } from "./queries";
import { defaultPrescription } from "./set-templates";
import type { RoutineExercise } from "./types";
import { mergeConditioning, type RoutineRowPatch } from "./api-bodies";
import type { ExercisePayload } from "./validate";

/**
 * What the /api/v1 routes read and how they edit routine rows — pure and
 * synchronous over GymData, like queries.ts. Every view is plain JSON in the
 * same camelCase shapes the write bodies take, so GET → edit → PUT
 * round-trips.
 */

// ---------------------------------------------------------------------------
// Read views
// ---------------------------------------------------------------------------

export function clientList(data: GymData) {
  return data.clients.map((c) => ({
    id: c.id,
    name: `${c.firstName} ${c.lastName}`.trim(),
    status: c.status,
    activeAssignment: data.assignments.find((a) => a.clientId === c.id && a.status === "active") ?? null,
  }));
}

export function routineList(data: GymData) {
  return data.routines.map((r) => ({
    id: r.id,
    name: r.name,
    rows: data.exercisesByRoutine.get(r.id)?.length ?? 0,
    programs: [...new Set(data.programDays.filter((d) => d.routineId === r.id).map((d) => d.programId))],
  }));
}

/** One routine with its rows (1-based `order`, as the editor numbers them)
 *  and each row's exercise name for readability. */
export function routineDetail(data: GymData, routineId: string) {
  const routine = data.routineById.get(routineId);
  if (!routine) return null;
  const rows = data.exercisesByRoutine.get(routineId) ?? [];
  return {
    ...routine,
    rows: rows.map((row) => ({
      ...row,
      exerciseName: data.exerciseById.get(row.exerciseId)?.name ?? row.exerciseId,
    })),
  };
}

export function programList(data: GymData) {
  return data.programs.map((p) => ({
    ...p,
    assignments: data.assignments.filter((a) => a.programId === p.id),
  }));
}

/** One program: its week × weekday grid (with routine names) and its
 *  assignments. */
export function programDetail(data: GymData, programId: string) {
  const program = data.programById.get(programId);
  if (!program) return null;
  const days = data.programDays.filter((d) => d.programId === programId);
  return {
    ...program,
    schedule: Array.from({ length: program.weeks }, (_, i) => i + 1).map((week) => ({
      week,
      days: days
        .filter((d) => d.week === week)
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
        .map((d) => ({
          dayOfWeek: d.dayOfWeek,
          routineId: d.routineId,
          routineName: data.routineById.get(d.routineId)?.name ?? d.routineId,
        })),
    })),
    assignments: data.assignments.filter((a) => a.programId === programId),
  };
}

export function exerciseList(data: GymData) {
  return data.exercises.map((e) => ({
    id: e.id,
    name: e.name,
    pattern: e.pattern,
    variants: (data.modalitiesByExercise.get(e.id) ?? []).map((m) => m.modalityId),
  }));
}

/** One exercise as the editor's ExercisePayload (+ id), the shape PUT takes.
 *  Built-in exercises carry hand-tuned scores (e.g. 9/5/4/3); a PUT must send
 *  role values (10/7/4/2) — the same snap the editor applies on save. */
export function exerciseDetail(
  data: GymData,
  exerciseId: string,
): (ExercisePayload & { id: string }) | null {
  const e = data.exerciseById.get(exerciseId);
  if (!e) return null;
  return {
    id: e.id,
    name: e.name,
    aliases: [...(e.aliases ?? [])],
    cues: [...(e.cues ?? [])],
    pattern: e.pattern,
    metricType: e.metricType,
    isCompound: e.isCompound,
    scores: (data.scoresByExercise.get(e.id) ?? []).map(({ muscleId, score }) => ({ muscleId, score })),
    modalities: (data.modalitiesByExercise.get(e.id) ?? []).map(({ exerciseId: _id, ...m }) => {
      void _id;
      return m;
    }),
  };
}

// ---------------------------------------------------------------------------
// Row edits (a routine is always saved whole, through one save_routine)
// ---------------------------------------------------------------------------

/** The catalog facts a row edit needs about one exercise × implement. */
export type RowVariant = Pick<Variant, "exerciseModality" | "pattern" | "metricType">;

/** Does the patch move the row to a different exercise × implement? */
export function swapsVariant(row: RoutineExercise, patch: RoutineRowPatch): boolean {
  return (
    (patch.exerciseId !== undefined && patch.exerciseId !== row.exerciseId) ||
    (patch.modalityId !== undefined && patch.modalityId !== row.modalityId)
  );
}

/** Apply a partial edit to a row. A swap takes the new variant's band role
 *  and unilateral mode — exactly what the editor's "Swap exercise" does —
 *  unless the patch sets them; sets, reps, rest, RIR, superset and notes
 *  stay. `variant` is required for a swap. */
export function patchRow(
  row: RoutineExercise,
  patch: RoutineRowPatch,
  variant: RowVariant | null,
): RoutineExercise {
  const next = { ...row, ...patch, conditioning: mergeConditioning(row.conditioning, patch.conditioning) };
  if (!swapsVariant(row, patch)) return next;
  if (!variant) throw new Error(`${next.exerciseId} has no ${next.modalityId} variant.`);
  const em = variant.exerciseModality;
  return {
    ...next,
    bandRole: patch.bandRole !== undefined ? patch.bandRole : (em.bandRoles[0] ?? null),
    unilateralMode: patch.unilateralMode ?? em.defaultUnilateralMode,
  };
}

/** A new row: the editor's default prescription for the variant, then the
 *  given fields on top. */
export function newRow(
  routineId: string,
  variant: RowVariant,
  patch: RoutineRowPatch,
): RoutineExercise {
  const base = defaultPrescription(
    routineId,
    { ...variant, exerciseName: "", exerciseAliases: [], modalityName: "", allowsFailure: true },
    0,
  );
  return { ...base, ...patch, conditioning: mergeConditioning(base.conditioning, patch.conditioning) };
}

/** 1-based row position → index, or a readable error. */
export function rowIndex(rows: readonly unknown[], position: number): number {
  if (!Number.isInteger(position) || position < 1 || position > rows.length) {
    throw new Error(`Row ${position} doesn't exist — this routine has ${rows.length} rows.`);
  }
  return position - 1;
}

/** Insert at a 1-based position (null → the end). */
export function insertRow<T>(rows: readonly T[], row: T, at: number | null): T[] {
  const index = at === null ? rows.length : at - 1;
  if (!Number.isInteger(index) || index < 0 || index > rows.length) {
    throw new Error(`at must be 1–${rows.length + 1}.`);
  }
  return [...rows.slice(0, index), row, ...rows.slice(index)];
}
