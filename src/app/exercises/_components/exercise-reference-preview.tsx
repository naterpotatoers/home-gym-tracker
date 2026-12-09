"use client";

import { useMemo, useState } from "react";
import { BodyHeatmap } from "@/components/body-heatmap";
import { Button, Field, Note, Select } from "@/components/ui";
import { exerciseLookup, scoreForRole, type ExerciseCatalog } from "@/lib/exercise-catalog";
import { heatFromScores } from "@/lib/heat";
import type { Exercise } from "@/lib/types";
import type { ScoreRow } from "./exercise-editor-rows";

/**
 * The live body-map preview of the roles being authored, beside a reference
 * exercise picked for comparison — so a skewed profile is visible before it
 * is saved. "Copy its muscles & variants" hands the reference back to the
 * editor, which owns the rows.
 */
export function ExerciseReferencePreview({
  exercise,
  name,
  scores,
  catalog,
  readOnly,
  onCopy,
}: {
  exercise: Exercise;
  /** The name as typed (unsaved), for the preview's title. */
  name: string;
  scores: ScoreRow[];
  catalog: ExerciseCatalog;
  readOnly: boolean;
  onCopy: (referenceId: string, referenceName: string) => void;
}) {
  const [referenceId, setReferenceId] = useState("");
  const { scoresByExercise } = exerciseLookup(catalog);
  const sortedExercises = useMemo(
    () => [...catalog.exercises].sort((a, b) => a.name.localeCompare(b.name)),
    [catalog],
  );
  const referenceName = catalog.exercises.find((e) => e.id === referenceId)?.name ?? referenceId;

  const previewValues = useMemo(
    () => heatFromScores(scores.map((s) => ({ muscleId: s.muscleId, score: scoreForRole(s.role) }))),
    [scores],
  );
  const referenceValues = useMemo(
    () => heatFromScores(scoresByExercise.get(referenceId) ?? []),
    [scoresByExercise, referenceId],
  );

  return (
    <div className="mt-4 grid gap-6 sm:grid-cols-2">
      {scores.length > 0 ? (
        <BodyHeatmap
          values={[...previewValues]}
          catalog={catalog}
          title={`${name || "This exercise"} (preview)`}
          maxLabel="score 10"
        />
      ) : (
        <Note>Add a muscle to preview this exercise on the body map.</Note>
      )}
      <div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Compare with">
            <Select
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
            >
              <option value="">— pick an exercise —</option>
              {sortedExercises
                .filter((e) => e.id !== exercise.id)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
            </Select>
          </Field>
          {!readOnly && (
            <Button onClick={() => onCopy(referenceId, referenceName)} disabled={!referenceId}>
              Copy its muscles &amp; variants
            </Button>
          )}
        </div>
        {referenceId && (
          <div className="mt-2">
            <BodyHeatmap
              values={[...referenceValues]}
              catalog={catalog}
              title={referenceName}
              maxLabel="score 10"
            />
          </div>
        )}
      </div>
    </div>
  );
}
