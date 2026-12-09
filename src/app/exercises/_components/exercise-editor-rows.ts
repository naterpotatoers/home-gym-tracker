import { roleForScore, type ScoreRole } from "@/lib/exercise-catalog";
import { newId } from "@/lib/ids";
import type { ExerciseModality, ExerciseMuscleScore, MuscleId } from "@/lib/types";

/** Rows carry a client-only `rowKey`: the muscle/modality select edits the
 *  row's own id, so keying by it would remount the row mid-edit (focus lost,
 *  "Advanced" collapsed). Stripped before snapshot and save (withoutKey). */
export type ScoreRow = { rowKey: string; muscleId: MuscleId; role: ScoreRole };
export type VariantRow = Omit<ExerciseModality, "exerciseId"> & { rowKey: string };

export function toScoreRows(scores: readonly ExerciseMuscleScore[]): ScoreRow[] {
  return scores.map((s) => ({
    rowKey: newId("row"),
    muscleId: s.muscleId,
    role: roleForScore(s.score),
  }));
}

export function toVariantRows(rows: readonly ExerciseModality[]): VariantRow[] {
  return rows.map((row) => ({
    rowKey: newId("row"),
    modalityId: row.modalityId,
    isDefault: row.isDefault,
    bandRoles: row.bandRoles,
    defaultUnilateralMode: row.defaultUnilateralMode,
    requiredEquipment: row.requiredEquipment,
    pinRisk: row.pinRisk,
    loadFactorOverride: row.loadFactorOverride,
    implements: row.implements,
    loadIncludesBodyweight: row.loadIncludesBodyweight,
    notes: row.notes,
  }));
}

/** A blank variant for `modalityId` — the default when it is the first. */
export function newVariantRow(modalityId: VariantRow["modalityId"], isDefault: boolean): VariantRow {
  return {
    rowKey: newId("row"),
    modalityId,
    isDefault,
    bandRoles: [],
    defaultUnilateralMode: "bilateral",
    requiredEquipment: [],
    pinRisk: false,
    loadFactorOverride: null,
    implements: null,
    loadIncludesBodyweight: false,
    notes: "",
  };
}
