import type {
  BpReading,
  Client,
  ClientProfile,
  ConditioningLog,
  ConditioningTarget,
  Assignment,
  Exercise,
  ExerciseModality,
  ExerciseMuscleScore,
  Food,
  FoodLog,
  Program,
  ProgramDay,
  Routine,
  RoutineExercise,
  Session,
  SetLog,
  Run,
  Walk,
  WeighIn,
} from "../types";

/**
 * snake_case rows ↔ camelCase domain types, both directions for every mutable
 * table. Postgres `date` columns round-trip as "YYYY-MM-DD" strings, matching
 * the app's date convention, so no date conversion happens here.
 *
 * `RoutineExercise.order` maps to the `sort_order` column — "order" is a
 * reserved word in SQL.
 *
 * The Row types below mirror `supabase/schema.sql` column-for-column,
 * with field types borrowed from the domain types so a change to either side
 * (renamed column, retyped field, new column) is a compile error in BOTH
 * mapper directions rather than a silent `undefined` at runtime.
 */

export type RoutineRow = {
  id: string;
  name: string;
  notes: string;
};

export type RoutineExerciseRow = {
  routine_id: string;
  sort_order: number;
  exercise_id: RoutineExercise["exerciseId"];
  modality_id: RoutineExercise["modalityId"];
  band_role: RoutineExercise["bandRole"];
  unilateral_mode: RoutineExercise["unilateralMode"];
  sets: number;
  rep_min: number | null;
  rep_max: number | null;
  duration_seconds: number | null;
  rest_seconds: number;
  target_rir: number | null;
  superset_group: string | null;
  notes: string;
} & ConditioningTargetColumns;

// Conditioning columns are optional: absent until
// supabase/migrations/2026-11-17-conditioning.sql runs. Writes include them
// only for conditioning rows, so strength writes keep working against an
// un-migrated table; reads treat a missing column as null.
type ConditioningTargetColumns = {
  interval_scheme?: string | null;
  target_watts?: number | null;
  target_rpm?: number | null;
};

type ConditioningLogColumns = ConditioningTargetColumns & {
  avg_watts?: number | null;
  max_watts?: number | null;
  avg_rpm?: number | null;
  calories?: number | null;
  /** 2026-11-23-bike-effort.sql. Read when present, written only when the
   *  set carries an `effort` key (see ConditioningLog.effort). */
  effort?: number | null;
};

function rowToTarget(r: ConditioningTargetColumns): ConditioningTarget {
  return {
    intervalScheme: r.interval_scheme ?? null,
    targetWatts: r.target_watts ?? null,
    targetRpm: r.target_rpm ?? null,
  };
}

function targetToRow(t: ConditioningTarget): Required<ConditioningTargetColumns> {
  return {
    interval_scheme: t.intervalScheme,
    target_watts: t.targetWatts,
    target_rpm: t.targetRpm,
  };
}

/** Null when every field is empty — a strength row, or a piece not entered yet. */
function orNull<T extends object>(value: T): T | null {
  return Object.values(value).some((v) => v !== null) ? value : null;
}

export type ProgramRow = {
  id: string;
  name: string;
  weeks: number;
  notes: string;
};

export type ProgramDayRow = {
  program_id: string;
  week: number;
  day_of_week: number;
  routine_id: string;
};

export type AssignmentRow = {
  id: string;
  program_id: string;
  client_id: Assignment["clientId"];
  start_date: string;
  status: Assignment["status"];
};

export type SessionRow = {
  id: string;
  client_id: Session["clientId"];
  date: string;
  assignment_id: string | null;
  routine_id: string | null;
  duration_minutes: number | null;
  rpe: number | null;
  condition: Session["condition"];
  status: Session["status"];
  notes: string;
};

export type SetLogRow = {
  id: string;
  session_id: string;
  position: number;
  exercise_id: SetLog["exerciseId"];
  modality_id: SetLog["modalityId"];
  set_number: number;
  unilateral_mode: SetLog["unilateralMode"];
  side: SetLog["side"];
  reps: number | null;
  weight_lbs: number | null;
  added_weight_lbs: number | null;
  band_id: SetLog["bandId"];
  band_role: SetLog["bandRole"];
  duration_seconds: number | null;
  distance_feet: number | null;
  rir: number | null;
  is_warmup: boolean;
  completed: boolean;
  notes: string;
} & ConditioningLogColumns;

export type ClientRow = {
  id: string;
  first_name: string;
  last_name: string;
  status: Client["status"];
  join_date: string;
  date_of_birth: string;
  height_inches: number;
  experience_level: Client["experienceLevel"];
  goal: Client["goal"];
  is_trainer: boolean;
  color: string | null;
  notes: string;
};

export type RunRow = {
  id: string;
  client_id: Run["clientId"];
  date: string;
  distance_miles: number;
  duration_seconds: number;
  kind: Run["kind"];
  avg_heart_rate: number | null;
  elevation_gain_ft: number | null;
  name: string;
  source: Run["source"];
  external_id: string | null;
  notes: string;
};

export type WalkRow = {
  id: string;
  client_id: Walk["clientId"];
  date: string;
  duration_seconds: number;
  distance_miles: number | null;
  felt: Walk["felt"];
  notes: string;
};

export function rowToWalk(r: WalkRow): Walk {
  return {
    id: r.id,
    clientId: r.client_id,
    date: r.date,
    durationSeconds: r.duration_seconds,
    distanceMiles: r.distance_miles,
    felt: r.felt,
    notes: r.notes,
  };
}

export function walkToRow(w: Walk): WalkRow {
  return {
    id: w.id,
    client_id: w.clientId,
    date: w.date,
    duration_seconds: w.durationSeconds,
    distance_miles: w.distanceMiles,
    felt: w.felt,
    notes: w.notes,
  };
}

export type BpReadingRow = {
  id: string;
  client_id: BpReading["clientId"];
  date: string;
  /** Postgres `time`: "07:30:00" on the way out, "07:30" accepted in. */
  time_of_day: string | null;
  systolic: number;
  diastolic: number;
  pulse: number | null;
  notes: string;
};

export function rowToBpReading(r: BpReadingRow): BpReading {
  return {
    id: r.id,
    clientId: r.client_id,
    date: r.date,
    time: r.time_of_day?.slice(0, 5) ?? null,
    systolic: r.systolic,
    diastolic: r.diastolic,
    pulse: r.pulse,
    notes: r.notes,
  };
}

export function bpReadingToRow(b: BpReading): BpReadingRow {
  return {
    id: b.id,
    client_id: b.clientId,
    date: b.date,
    time_of_day: b.time,
    systolic: b.systolic,
    diastolic: b.diastolic,
    pulse: b.pulse,
    notes: b.notes,
  };
}

export function rowToRun(r: RunRow): Run {
  return {
    id: r.id,
    clientId: r.client_id,
    date: r.date,
    distanceMiles: r.distance_miles,
    durationSeconds: r.duration_seconds,
    kind: r.kind,
    avgHeartRate: r.avg_heart_rate,
    elevationGainFt: r.elevation_gain_ft,
    name: r.name,
    source: r.source,
    externalId: r.external_id,
    notes: r.notes,
  };
}

export function runToRow(r: Run): RunRow {
  return {
    id: r.id,
    client_id: r.clientId,
    date: r.date,
    distance_miles: r.distanceMiles,
    duration_seconds: r.durationSeconds,
    kind: r.kind,
    avg_heart_rate: r.avgHeartRate,
    elevation_gain_ft: r.elevationGainFt,
    name: r.name,
    source: r.source,
    external_id: r.externalId,
    notes: r.notes,
  };
}

export type WeighInRow = {
  id: string;
  client_id: WeighIn["clientId"];
  date: string;
  bodyweight_lbs: number;
};

export type FoodRow = {
  id: string;
  name: string;
  category: Food["category"];
  plate_kcal: number;
  plate_protein_g: number;
  plate_carbs_g: number;
  plate_fat_g: number;
};

export type FoodLogRow = {
  id: string;
  client_id: FoodLog["clientId"];
  date: string;
  food_id: string;
  plate_fraction: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

export type ExerciseRow = {
  id: string;
  name: string;
  aliases: string[];
  pattern: Exercise["pattern"];
  metric_type: Exercise["metricType"];
  is_compound: boolean;
  /** Absent before 2026-11-18-exercise-cues.sql (and omitted on write when
   *  empty, so creating an exercise works on a DB without the column). */
  cues?: string[];
};

export type ExerciseMuscleScoreRow = {
  exercise_id: ExerciseMuscleScore["exerciseId"];
  muscle_id: ExerciseMuscleScore["muscleId"];
  score: number;
};

export type ExerciseModalityRow = {
  exercise_id: ExerciseModality["exerciseId"];
  modality_id: ExerciseModality["modalityId"];
  is_default: boolean;
  band_roles: ExerciseModality["bandRoles"];
  default_unilateral_mode: ExerciseModality["defaultUnilateralMode"];
  required_equipment: ExerciseModality["requiredEquipment"];
  pin_risk: boolean;
  load_factor_override: number | null;
  // Optional: absent until supabase/migrations/2026-10-24-audit-fixes.sql
  // runs. Writes omit them at their column defaults so inserts keep working
  // against an un-migrated table.
  implements?: 1 | 2 | null;
  load_includes_bodyweight?: boolean;
  notes: string;
};

export function rowToRoutine(r: RoutineRow): Routine {
  return { id: r.id, name: r.name, notes: r.notes };
}

export function routineToRow(r: Routine): RoutineRow {
  return { id: r.id, name: r.name, notes: r.notes };
}

export function rowToRoutineExercise(r: RoutineExerciseRow): RoutineExercise {
  return {
    routineId: r.routine_id,
    order: r.sort_order,
    exerciseId: r.exercise_id,
    modalityId: r.modality_id,
    bandRole: r.band_role,
    unilateralMode: r.unilateral_mode,
    sets: r.sets,
    repMin: r.rep_min,
    repMax: r.rep_max,
    durationSeconds: r.duration_seconds,
    restSeconds: r.rest_seconds,
    targetRir: r.target_rir,
    supersetGroup: r.superset_group,
    notes: r.notes,
    conditioning: orNull(rowToTarget(r)),
  };
}

export function routineExerciseToRow(e: RoutineExercise): RoutineExerciseRow {
  return {
    routine_id: e.routineId,
    sort_order: e.order,
    exercise_id: e.exerciseId,
    modality_id: e.modalityId,
    band_role: e.bandRole,
    unilateral_mode: e.unilateralMode,
    sets: e.sets,
    rep_min: e.repMin,
    rep_max: e.repMax,
    duration_seconds: e.durationSeconds,
    rest_seconds: e.restSeconds,
    target_rir: e.targetRir,
    superset_group: e.supersetGroup,
    notes: e.notes,
    ...(e.conditioning ? targetToRow(e.conditioning) : {}),
  };
}

export function rowToProgram(r: ProgramRow): Program {
  return { id: r.id, name: r.name, weeks: r.weeks, notes: r.notes };
}

export function programToRow(p: Program): ProgramRow {
  return { id: p.id, name: p.name, weeks: p.weeks, notes: p.notes };
}

export function rowToProgramDay(r: ProgramDayRow): ProgramDay {
  return {
    programId: r.program_id,
    week: r.week,
    dayOfWeek: r.day_of_week,
    routineId: r.routine_id,
  };
}

export function programDayToRow(d: ProgramDay): ProgramDayRow {
  return {
    program_id: d.programId,
    week: d.week,
    day_of_week: d.dayOfWeek,
    routine_id: d.routineId,
  };
}

export function rowToAssignment(r: AssignmentRow): Assignment {
  return {
    id: r.id,
    programId: r.program_id,
    clientId: r.client_id,
    startDate: r.start_date,
    status: r.status,
  };
}

/** The columns finishing a session writes (the end-of-workout check-in). */
export function finishToRow(
  check: Pick<Session, "durationMinutes" | "notes" | "rpe" | "condition">,
): Pick<SessionRow, "status" | "duration_minutes" | "notes" | "rpe" | "condition"> {
  return {
    status: "completed",
    duration_minutes: check.durationMinutes,
    notes: check.notes,
    rpe: check.rpe,
    condition: check.condition,
  };
}

export function rowToSession(r: SessionRow): Session {
  return {
    id: r.id,
    clientId: r.client_id,
    date: r.date,
    assignmentId: r.assignment_id,
    routineId: r.routine_id,
    durationMinutes: r.duration_minutes,
    rpe: r.rpe,
    condition: r.condition,
    status: r.status,
    notes: r.notes,
  };
}

export function sessionToRow(s: Session): SessionRow {
  return {
    id: s.id,
    client_id: s.clientId,
    date: s.date,
    assignment_id: s.assignmentId,
    routine_id: s.routineId,
    duration_minutes: s.durationMinutes,
    rpe: s.rpe,
    condition: s.condition,
    status: s.status,
    notes: s.notes,
  };
}

export function rowToSetLog(r: SetLogRow): SetLog {
  return {
    id: r.id,
    sessionId: r.session_id,
    position: r.position,
    exerciseId: r.exercise_id,
    modalityId: r.modality_id,
    setNumber: r.set_number,
    unilateralMode: r.unilateral_mode,
    side: r.side,
    reps: r.reps,
    weightLbs: r.weight_lbs,
    addedWeightLbs: r.added_weight_lbs,
    bandId: r.band_id,
    bandRole: r.band_role,
    durationSeconds: r.duration_seconds,
    distanceFeet: r.distance_feet,
    rir: r.rir,
    isWarmup: r.is_warmup,
    completed: r.completed,
    notes: r.notes,
    conditioning: orNull<ConditioningLog>({
      ...rowToTarget(r),
      avgWatts: r.avg_watts ?? null,
      maxWatts: r.max_watts ?? null,
      avgRpm: r.avg_rpm ?? null,
      calories: r.calories ?? null,
      ...(r.effort !== undefined && r.effort !== null ? { effort: r.effort } : {}),
    }),
  };
}

export function setLogToRow(s: SetLog): SetLogRow {
  return {
    id: s.id,
    session_id: s.sessionId,
    position: s.position,
    exercise_id: s.exerciseId,
    modality_id: s.modalityId,
    set_number: s.setNumber,
    unilateral_mode: s.unilateralMode,
    side: s.side,
    reps: s.reps,
    weight_lbs: s.weightLbs,
    added_weight_lbs: s.addedWeightLbs,
    band_id: s.bandId,
    band_role: s.bandRole,
    duration_seconds: s.durationSeconds,
    distance_feet: s.distanceFeet,
    rir: s.rir,
    is_warmup: s.isWarmup,
    completed: s.completed,
    notes: s.notes,
    ...(s.conditioning
      ? {
          ...targetToRow(s.conditioning),
          avg_watts: s.conditioning.avgWatts,
          max_watts: s.conditioning.maxWatts,
          avg_rpm: s.conditioning.avgRpm,
          calories: s.conditioning.calories,
          ...(s.conditioning.effort !== undefined ? { effort: s.conditioning.effort } : {}),
        }
      : {}),
  };
}

export function rowToClient(r: ClientRow): Client {
  return {
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name,
    status: r.status,
    joinDate: r.join_date,
    dateOfBirth: r.date_of_birth,
    heightInches: r.height_inches,
    experienceLevel: r.experience_level,
    goal: r.goal,
    isTrainer: r.is_trainer,
    color: r.color,
    notes: r.notes,
  };
}

/** The profile form's columns only — an update must not touch the rest. */
export function clientProfileToRow(
  p: ClientProfile,
): Pick<
  ClientRow,
  "first_name" | "date_of_birth" | "height_inches" | "experience_level" | "goal" | "color" | "notes"
> {
  return {
    first_name: p.firstName,
    date_of_birth: p.dateOfBirth,
    height_inches: p.heightInches,
    experience_level: p.experienceLevel,
    goal: p.goal,
    color: p.color,
    notes: p.notes,
  };
}

export function clientToRow(c: Client): ClientRow {
  return {
    id: c.id,
    first_name: c.firstName,
    last_name: c.lastName,
    status: c.status,
    join_date: c.joinDate,
    date_of_birth: c.dateOfBirth,
    height_inches: c.heightInches,
    experience_level: c.experienceLevel,
    goal: c.goal,
    is_trainer: c.isTrainer,
    color: c.color,
    notes: c.notes,
  };
}

export function rowToWeighIn(r: WeighInRow): WeighIn {
  return {
    id: r.id,
    clientId: r.client_id,
    date: r.date,
    bodyweightLbs: r.bodyweight_lbs,
  };
}

export function weighInToRow(w: WeighIn): WeighInRow {
  return {
    id: w.id,
    client_id: w.clientId,
    date: w.date,
    bodyweight_lbs: w.bodyweightLbs,
  };
}

export function rowToFood(r: FoodRow): Food {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    plateKcal: r.plate_kcal,
    plateProteinG: r.plate_protein_g,
    plateCarbsG: r.plate_carbs_g,
    plateFatG: r.plate_fat_g,
  };
}

export function foodToRow(f: Food): FoodRow {
  return {
    id: f.id,
    name: f.name,
    category: f.category,
    plate_kcal: f.plateKcal,
    plate_protein_g: f.plateProteinG,
    plate_carbs_g: f.plateCarbsG,
    plate_fat_g: f.plateFatG,
  };
}

export function rowToExercise(r: ExerciseRow): Exercise {
  return {
    id: r.id,
    name: r.name,
    // `?? []` tolerates a DB whose exercises table predates the aliases
    // column, so reads stay safe until schema.sql's current shape is applied.
    aliases: r.aliases ?? [],
    pattern: r.pattern,
    metricType: r.metric_type,
    isCompound: r.is_compound,
    cues: r.cues ?? [],
  };
}

export function exerciseToRow(e: Exercise): ExerciseRow {
  return {
    id: e.id,
    name: e.name,
    aliases: [...(e.aliases ?? [])],
    pattern: e.pattern,
    metric_type: e.metricType,
    is_compound: e.isCompound,
    ...((e.cues ?? []).length > 0 ? { cues: [...e.cues!] } : {}),
  };
}

export function rowToExerciseMuscleScore(
  r: ExerciseMuscleScoreRow,
): ExerciseMuscleScore {
  return { exerciseId: r.exercise_id, muscleId: r.muscle_id, score: r.score };
}

export function exerciseMuscleScoreToRow(
  s: ExerciseMuscleScore,
): ExerciseMuscleScoreRow {
  return { exercise_id: s.exerciseId, muscle_id: s.muscleId, score: s.score };
}

export function rowToExerciseModality(r: ExerciseModalityRow): ExerciseModality {
  return {
    exerciseId: r.exercise_id,
    modalityId: r.modality_id,
    isDefault: r.is_default,
    bandRoles: r.band_roles,
    defaultUnilateralMode: r.default_unilateral_mode,
    requiredEquipment: r.required_equipment,
    pinRisk: r.pin_risk,
    loadFactorOverride: r.load_factor_override,
    implements: r.implements ?? null,
    loadIncludesBodyweight: r.load_includes_bodyweight ?? false,
    notes: r.notes,
  };
}

export function exerciseModalityToRow(m: ExerciseModality): ExerciseModalityRow {
  return {
    exercise_id: m.exerciseId,
    modality_id: m.modalityId,
    is_default: m.isDefault,
    band_roles: m.bandRoles,
    default_unilateral_mode: m.defaultUnilateralMode,
    required_equipment: m.requiredEquipment,
    pin_risk: m.pinRisk,
    load_factor_override: m.loadFactorOverride,
    ...(m.implements !== null && { implements: m.implements }),
    ...(m.loadIncludesBodyweight && { load_includes_bodyweight: true }),
    notes: m.notes,
  };
}

/**
 * A variant row for the `save_exercise` RPC. It rebuilds rows with
 * `jsonb_populate_recordset`, which turns a missing key into NULL rather than
 * the column default. So the NOT NULL `load_includes_bodyweight` must always be
 * sent here; on a table without the column the key is simply ignored.
 */
export function exerciseModalityToRpcRow(m: ExerciseModality): ExerciseModalityRow {
  return { ...exerciseModalityToRow(m), load_includes_bodyweight: m.loadIncludesBodyweight };
}

export function rowToFoodLog(r: FoodLogRow): FoodLog {
  return {
    id: r.id,
    clientId: r.client_id,
    date: r.date,
    foodId: r.food_id,
    plateFraction: r.plate_fraction,
    kcal: r.kcal,
    proteinG: r.protein_g,
    carbsG: r.carbs_g,
    fatG: r.fat_g,
  };
}

export function foodLogToRow(l: FoodLog): FoodLogRow {
  return {
    id: l.id,
    client_id: l.clientId,
    date: l.date,
    food_id: l.foodId,
    plate_fraction: l.plateFraction,
    kcal: l.kcal,
    protein_g: l.proteinG,
    carbs_g: l.carbsG,
    fat_g: l.fatG,
  };
}
