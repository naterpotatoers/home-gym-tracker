"use client";

import type { Dispatch, SetStateAction } from "react";
import { PlusIcon, TrashIcon } from "@/components/icons";
import { Button, IconButton, Note, Select } from "@/components/ui";
import { muscleById, muscles } from "@/lib/data/muscles";
import {
  isStrengthPattern,
  MAX_PRIMARY_MUSCLES,
  MAX_SCORED_MUSCLES,
  SCORE_ROLES,
  type ScoreRole,
} from "@/lib/exercise-catalog";
import { newId } from "@/lib/ids";
import type { MovementPattern, MuscleId } from "@/lib/types";
import type { ScoreRow } from "./exercise-editor-rows";

/**
 * "Muscles worked": one row per muscle with its ROLE (primary / secondary /
 * supporting / stabilizer), not a free 0–10 number — the guardrail that keeps
 * a hand-added exercise from claiming an inflated profile. At most
 * MAX_PRIMARY_MUSCLES primaries and MAX_SCORED_MUSCLES rows.
 */
export function ExerciseScoreRows({
  scores,
  setScores,
  pattern,
  readOnly,
}: {
  scores: ScoreRow[];
  setScores: Dispatch<SetStateAction<ScoreRow[]>>;
  pattern: MovementPattern;
  readOnly: boolean;
}) {
  const primaryCount = scores.filter((s) => s.role === "primary").length;
  const usedMuscles = new Set(scores.map((s) => s.muscleId));

  function patchScore(index: number, changes: Partial<ScoreRow>) {
    setScores((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  }

  function addScoreRow() {
    const next = muscles.find((m) => !usedMuscles.has(m.id));
    if (!next) return;
    setScores((prev) => [
      ...prev,
      { rowKey: newId("row"), muscleId: next.id, role: prev.length === 0 ? "primary" : "supporting" },
    ]);
  }

  return (
    <>
      <h3 className="text-sm font-semibold">Muscles worked</h3>
      <Note>
        Roles, not free numbers, keep the heat map honest: Primary (10) — the
        movement exists to train it, at most {MAX_PRIMARY_MUSCLES}; Secondary
        (7) — works hard every rep; Supporting (4) — assists; Stabilizer (2)
        — holds position.
      </Note>
      {!isStrengthPattern(pattern) && (
        <Note>
          {pattern === "mobility" ? "Mobility" : "Conditioning"} work carries
          no muscle scores on purpose — it&apos;s excluded from volume math
          entirely.
        </Note>
      )}
      {/* Two columns of muscle rows on iPad landscape and up. */}
      <ul className="mt-2 grid gap-2 lg:grid-cols-2 lg:gap-x-6">
        {scores.map((row, index) => (
          <li key={row.rowKey} className="flex items-center gap-2">
            <Select
              size="sm"
              value={row.muscleId}
              onChange={(e) => patchScore(index, { muscleId: e.target.value as MuscleId })}
              disabled={readOnly}
              className="min-w-0 flex-1"
            >
              {muscles
                .filter((m) => m.id === row.muscleId || !usedMuscles.has(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </Select>
            <Select
              size="sm"
              value={row.role}
              onChange={(e) => patchScore(index, { role: e.target.value as ScoreRole })}
              disabled={readOnly}
            >
              {SCORE_ROLES.map((r) => (
                <option
                  key={r.role}
                  value={r.role}
                  disabled={
                    r.role === "primary" &&
                    row.role !== "primary" &&
                    primaryCount >= MAX_PRIMARY_MUSCLES
                  }
                >
                  {r.label} ({r.score})
                </option>
              ))}
            </Select>
            {!readOnly && (
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => setScores((prev) => prev.filter((_, i) => i !== index))}
                aria-label={`Remove ${muscleById.get(row.muscleId)?.name ?? row.muscleId}`}
              >
                <TrashIcon size={16} />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <Button
          size="sm"
          className="mt-2"
          onClick={addScoreRow}
          disabled={scores.length >= MAX_SCORED_MUSCLES}
        >
          <PlusIcon size={14} /> Add muscle
          {scores.length >= MAX_SCORED_MUSCLES && ` (max ${MAX_SCORED_MUSCLES})`}
        </Button>
      )}
    </>
  );
}
