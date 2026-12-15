"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui";
import { finisherGroupLabel, finisherGroups, finisherPrescriptions, type FinisherOption } from "@/lib/care";
import { isBuiltCoreRoutine } from "@/lib/core-builder";
import type { AddedFinisher } from "@/lib/live-session";
import type { RoutineExercise } from "@/lib/types";

const PICK_EXERCISE = "__exercise";
const BUILD_CORE = "__core";

/**
 * "Continue your workout?" — the first question of the end-of-session
 * check-in. Picking a finisher appends its exercises to THIS session (same
 * card, same board, one review at the end); "Build a core finisher…" opens
 * the core builder (when `onBuildCore` is given); "Pick an exercise…" opens
 * the exercise picker. The select resets after every pick, so it always
 * reads "No — wrap up" until asked again.
 */
export function ContinuePrompt({
  options,
  disabled = false,
  pending = false,
  onRoutine,
  onBuildCore,
  onExercise,
}: {
  /** Finishers not yet added in this view, suggested ones first. */
  options: readonly FinisherOption[];
  disabled?: boolean;
  /** A finisher is being appended (one load lookup per exercise). */
  pending?: boolean;
  onRoutine: (option: FinisherOption) => void;
  /** Offer the core builder — left out once a build is in the session. */
  onBuildCore?: () => void;
  onExercise: () => void;
}) {
  const groups = finisherGroups(options);
  const core = finisherGroupLabel("core");
  // Core sits where FINISHER_GROUPS puts it: after care, before conditioning.
  const coreAt = groups.findIndex((g) => g.label === finisherGroupLabel("conditioning"));
  const coreGroup = onBuildCore && (
    <optgroup key={core} label={core}>
      <option value={BUILD_CORE}>Build a core finisher…</option>
    </optgroup>
  );

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">
        Continue your workout?
        {pending && <span className="ml-2 font-normal text-muted">Adding…</span>}
      </span>
      <Select
        value=""
        disabled={disabled || pending}
        onChange={(e) => {
          const value = e.target.value;
          if (value === PICK_EXERCISE) onExercise();
          else if (value === BUILD_CORE) onBuildCore?.();
          else {
            const option = options.find((o) => o.id === value);
            if (option) onRoutine(option);
          }
        }}
        className="w-full sm:max-w-sm"
      >
        <option value="">No — wrap up</option>
        {groups.map((group, i) => [
          i === coreAt && coreGroup,
          <optgroup key={group.label} label={group.label}>
            {group.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.text}
              </option>
            ))}
          </optgroup>,
        ])}
        {coreAt < 0 && coreGroup}
        <optgroup label="Something else">
          <option value={PICK_EXERCISE}>Pick an exercise…</option>
        </optgroup>
      </Select>
    </label>
  );
}

/**
 * Finishers added to the session: their prescriptions join the session's own
 * (rx line, supersets and rest for the appended blocks; labels namespaced by
 * finisherPrescriptions) and they drop out of the prompt. Starts from the
 * ones the server found in the set list (addedFinishers), so a reload keeps
 * a circuit a circuit. `coreAdded`: a core build is in — one per session.
 */
export function useFinisherAddOns(
  finishers: readonly FinisherOption[],
  prescriptions: readonly RoutineExercise[],
  initialAdded: readonly AddedFinisher[] = [],
) {
  const [added, setAdded] = useState<AddedFinisher[]>(() => [...initialAdded]);
  const allPrescriptions = useMemo(
    () => [...prescriptions, ...added.flatMap(finisherPrescriptions)],
    [prescriptions, added],
  );
  const remaining = useMemo(
    () => finishers.filter((f) => !added.some((a) => a.id === f.id)),
    [finishers, added],
  );
  return {
    allPrescriptions,
    remaining,
    coreAdded: added.some((a) => isBuiltCoreRoutine(a.id)),
    markAdded: (finisher: AddedFinisher) =>
      setAdded((prev) => [...prev.filter((a) => a.id !== finisher.id), finisher]),
  };
}
