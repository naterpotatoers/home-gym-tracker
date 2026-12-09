"use client";

import { useState } from "react";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { SaveIcon } from "@/components/icons";
import { Button, Card, Checkbox, ErrorText, Field, Input, Select } from "@/components/ui";
import { deleteExercise, saveExercise } from "@/lib/actions/exercises";
import {
  exerciseLookup,
  MAX_CUE_LENGTH,
  MAX_CUES,
  METRIC_LABELS,
  METRIC_ORDER,
  PATTERN_LABELS,
  PATTERN_ORDER,
  scoreForRole,
  type ExerciseCatalog,
} from "@/lib/exercise-catalog";
import { unwrap } from "@/lib/action-result";
import { errorMessage } from "@/lib/format";
import { parseAliases, parseCues } from "@/lib/names";
import { withoutKey } from "@/lib/row-keys";
import type {
  Exercise,
  ExerciseModality,
  ExerciseMuscleScore,
  MetricType,
  MovementPattern,
} from "@/lib/types";
import type { ExercisePayload } from "@/lib/validate";
import { toScoreRows, toVariantRows, type ScoreRow, type VariantRow } from "./exercise-editor-rows";
import { ExerciseReferencePreview } from "./exercise-reference-preview";
import { ExerciseScoreRows } from "./exercise-score-rows";
import { ExerciseVariantRows } from "./exercise-variant-rows";
import { useUnsavedGuard } from "./unsaved-guard";

/**
 * Full authoring for one exercise: basics, muscle roles, and modality
 * variants, with an explicit Save. Muscle work is authored as ROLES (primary/
 * secondary/supporting/stabilizer), not free 0–10 numbers — the guardrail
 * that keeps a hand-added exercise from claiming an inflated profile and
 * skewing the heat map. The live preview makes what you're claiming visible
 * next to a reference exercise before you save.
 */
export function ExerciseEditor({
  exercise,
  initialScores,
  initialModalities,
  catalog,
  readOnly,
}: {
  exercise: Exercise;
  initialScores: ExerciseMuscleScore[];
  initialModalities: ExerciseModality[];
  catalog: ExerciseCatalog;
  readOnly: boolean;
}) {
  const [name, setName] = useState(exercise.name);
  const [aliasText, setAliasText] = useState((exercise.aliases ?? []).join(", "));
  // Always MAX_CUES inputs; blanks are dropped on save.
  const [cueInputs, setCueInputs] = useState<string[]>(() =>
    Array.from({ length: MAX_CUES }, (_, i) => exercise.cues?.[i] ?? ""),
  );
  const [pattern, setPattern] = useState<MovementPattern>(exercise.pattern);
  const [metricType, setMetricType] = useState<MetricType>(exercise.metricType);
  const [isCompound, setIsCompound] = useState(exercise.isCompound);
  const [scores, setScores] = useState<ScoreRow[]>(() => toScoreRows(initialScores));
  const [variants, setVariants] = useState<VariantRow[]>(() =>
    toVariantRows(initialModalities),
  );
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  // Dirty = the form differs from what was last loaded or saved. Derived from
  // a snapshot (not an "edited" flag) so undoing an edit counts as clean.
  const snapshot = JSON.stringify({
    name,
    aliasText,
    cues: parseCues(cueInputs),
    pattern,
    metricType,
    isCompound,
    scores: scores.map(withoutKey),
    variants: variants.map(withoutKey),
  });
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const dirty = !readOnly && snapshot !== savedSnapshot;
  useUnsavedGuard(dirty);
  const status =
    saveState === "saving"
      ? "Saving…"
      : dirty
        ? "Unsaved changes"
        : saveState === "saved"
          ? "Saved"
          : "";

  /** Copy a compared exercise's profile as a starting state — optional; a
   *  blank slate stays fully supported. Confirms before overwriting work. */
  function copyFromReference(referenceId: string, referenceName: string) {
    if (!referenceId) return;
    if (
      (scores.length > 0 || variants.length > 0) &&
      !window.confirm(`Replace this exercise's muscles and variants with ${referenceName}'s?`)
    ) {
      return;
    }
    const { scoresByExercise, modalitiesByExercise } = exerciseLookup(catalog);
    setScores(toScoreRows(scoresByExercise.get(referenceId) ?? []));
    setVariants(toVariantRows(modalitiesByExercise.get(referenceId) ?? []));
  }

  async function handleSave() {
    setError(null);
    setSaveState("saving");
    try {
      const payload: ExercisePayload = {
        name,
        aliases: parseAliases(aliasText),
        cues: parseCues(cueInputs),
        pattern,
        metricType,
        isCompound,
        scores: scores.map((s) => ({
          muscleId: s.muscleId,
          score: scoreForRole(s.role),
        })),
        modalities: variants.map(withoutKey),
      };
      await unwrap(saveExercise(exercise.id, payload));
      setSavedSnapshot(snapshot);
      setSaveState("saved");
    } catch (e) {
      setSaveState("idle");
      setError(errorMessage(e, "Save failed."));
    }
  }

  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{exercise.name}</h2>
      </div>

      {/* Basics */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Name">
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={readOnly}
              className="w-full"
            />
          </Field>
        </div>
        <Field label="Pattern">
          <Select
            value={pattern}
            onChange={(e) => setPattern(e.target.value as MovementPattern)}
            disabled={readOnly}
          >
            {PATTERN_ORDER.map((p) => (
              <option key={p} value={p}>
                {PATTERN_LABELS[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Measured by">
          <Select
            value={metricType}
            onChange={(e) => setMetricType(e.target.value as MetricType)}
            disabled={readOnly}
          >
            {METRIC_ORDER.map((metric) => (
              <option key={metric} value={metric}>
                {METRIC_LABELS[metric]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="col-span-2 sm:col-span-3">
          <Field label="Also known as (comma-separated)">
            <Input
              type="text"
              value={aliasText}
              onChange={(e) => setAliasText(e.target.value)}
              disabled={readOnly}
              placeholder="Overhead Press, OHP"
              className="w-full"
            />
          </Field>
        </div>
        <fieldset className="col-span-2 sm:col-span-3">
          <legend className="mb-1 text-[11px] uppercase tracking-wide text-muted">
            Cues · shown by Explain exercise ({MAX_CUES} max)
          </legend>
          <div className="space-y-1.5">
            {cueInputs.map((cue, i) => (
              <Input
                key={i}
                type="text"
                value={cue}
                maxLength={MAX_CUE_LENGTH}
                onChange={(e) => {
                  const value = e.target.value;
                  setCueInputs((prev) => prev.map((c, j) => (j === i ? value : c)));
                }}
                disabled={readOnly}
                aria-label={`Cue ${i + 1}`}
                placeholder={
                  ["Setup — e.g. “Brace before you descend.”", "The movement", "The common mistake"][i]
                }
                className="w-full"
              />
            ))}
          </div>
        </fieldset>
        <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm sm:col-span-3">
          <Checkbox
            checked={isCompound}
            onChange={(e) => setIsCompound(e.target.checked)}
            disabled={readOnly}
          />
          Compound (multi-joint) movement
        </label>
      </div>

      {/* Muscle roles */}
      <div className="mt-5 border-t border-border pt-4">
        <ExerciseScoreRows
          scores={scores}
          setScores={setScores}
          pattern={pattern}
          readOnly={readOnly}
        />

        {/* Live preview vs a reference — skew is visible before saving. */}
        <ExerciseReferencePreview
          exercise={exercise}
          name={name}
          scores={scores}
          catalog={catalog}
          readOnly={readOnly}
          onCopy={copyFromReference}
        />
      </div>

      {/* Modality variants */}
      <div className="mt-5 border-t border-border pt-4">
        <ExerciseVariantRows
          exerciseId={exercise.id}
          variants={variants}
          setVariants={setVariants}
          readOnly={readOnly}
        />
      </div>

      {/* Save / delete — sticky so Save is always reachable on a long form;
          below md it rides above the fixed bottom tab bar. */}
      {!readOnly && (
        <div className="sticky bottom-[var(--above-tab-bar)] z-30 -mx-4 -mb-4 mt-5 flex flex-wrap items-center gap-2 rounded-b-xl border-t border-border bg-surface px-4 py-3 md:bottom-0">
          <Button
            variant="primary"
            onClick={handleSave}
            disabled={saveState === "saving"}
          >
            <SaveIcon size={16} /> Save exercise
          </Button>
          <span role="status" className="text-sm text-muted">
            {status}
          </span>
          {error && <ErrorText>{error}</ErrorText>}
          <ConfirmDeleteButton
            action={deleteExercise.bind(null, exercise.id)}
            confirmText={`Delete ${exercise.name}? Only possible while nothing has been logged or prescribed with it.`}
            ariaLabel={`Delete ${exercise.name}`}
            className="ml-auto text-danger-text"
          />
        </div>
      )}
    </Card>
  );
}
