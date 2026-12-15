"use client";

import { useState } from "react";
import { ExerciseInfoSheet } from "@/components/exercise-info-sheet";
import { ExercisePicker } from "@/components/exercise-picker";
import { CopyIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { MuscleGroupLegend } from "@/components/muscle-group-legend";
import { OverflowMenu } from "@/components/overflow-menu";
import { RoutineCoverageSheet } from "@/components/routine-coverage-sheet";
import { RoutineRow } from "@/components/routine-row";
import { SupersetFrame } from "@/components/superset-frame";
import { runAction } from "@/components/run-action";
import { BackLink, Button, ErrorText, FOCUS_RING, Input, Textarea } from "@/components/ui";
import { useDebouncedSave } from "@/components/use-debounced-save";
import { deleteRoutine, duplicateRoutine, saveRoutine } from "@/lib/actions/routines";
import { exerciseLookup, type ExerciseCatalog } from "@/lib/exercise-catalog";
import { newId } from "@/lib/ids";
import type { Variant } from "@/lib/queries";
import { withoutKey } from "@/lib/row-keys";
import { leadWithMostSets, supersetRuns, supersetSlot } from "@/lib/session-labels";
import { defaultPrescription } from "@/lib/set-templates";
import type { Routine, RoutineExercise } from "@/lib/types";

type PickerTarget = { mode: "add" } | { mode: "replace"; index: number };

/** A row plus a client-only identity. Rows have no id of their own (the PK is
 *  routine × sort_order), and an index/exercise key would remount a card on
 *  every reorder — losing its local state (rep mode, open details). */
type EditorRow = RoutineExercise & { rowKey: string };

function withKey(row: RoutineExercise): EditorRow {
  return { ...row, rowKey: newId("row") };
}

/**
 * The routine editor: name, notes and the ordered rows, autosaved a second
 * after the last change. One row is open at a time (RoutineRow); the picker
 * adds or swaps an exercise, and the coverage sheet shows what the rows train.
 * A superset's rows sit in one labelled frame, kept led by the row with the
 * most sets (leadWithMostSets — writeRoutine stores them that way too), so
 * the editor shows the order the workout runs.
 */
export function RoutineEditor({
  routine,
  initialRows,
  variants,
  catalog,
  recentKeys,
}: {
  routine: Routine;
  initialRows: RoutineExercise[];
  variants: Variant[];
  catalog: ExerciseCatalog;
  recentKeys?: string[];
}) {
  const [name, setName] = useState(routine.name);
  const [notes, setNotes] = useState(routine.notes);
  const [rows, setRawRows] = useState<EditorRow[]>(() => leadWithMostSets(initialRows).map(withKey));
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [explaining, setExplaining] = useState<EditorRow | null>(null);
  const [coverageOpen, setCoverageOpen] = useState(false);
  /** The one row open for editing — everything else is a one-line summary. */
  const [openKey, setOpenKey] = useState<string | null>(null);

  // Debounced autosave — every edit persists ~1s after the last change.
  const autosave = useDebouncedSave(
    [name, notes, rows, routine.id],
    () => saveRoutine(routine.id, { name, notes }, rows.map(withoutKey)),
  );
  const { saveState, error, setError } = autosave;

  /** Every row edit goes through here: a superset stays led by its row with
   *  the most sets. A no-op (move past either end) stays a no-op. */
  function setRows(update: (prev: EditorRow[]) => EditorRow[]) {
    setRawRows((prev) => {
      const next = update(prev);
      return next === prev ? prev : leadWithMostSets(next);
    });
  }

  function patch(index: number, changes: Partial<RoutineExercise>) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  }

  function move(index: number, delta: -1 | 1) {
    setRows((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function handlePick(variant: Variant) {
    if (!picker) return;
    if (picker.mode === "add") {
      const added = withKey(defaultPrescription(routine.id, variant, rows.length + 1));
      setRows((prev) => [...prev, added]);
      setOpenKey(added.rowKey);
    } else {
      const em = variant.exerciseModality;
      patch(picker.index, {
        exerciseId: em.exerciseId,
        modalityId: em.modalityId,
        bandRole: em.bandRoles[0] ?? null,
        unilateralMode: em.defaultUnilateralMode,
      });
    }
    setPicker(null);
  }

  async function handleDuplicate() {
    setError(null);
    await runAction(
      async () => {
        // The copy is made from the DB — save the last second's edits first.
        await autosave.flush();
        return duplicateRoutine(routine.id);
      },
      setError,
      "Duplicate failed.",
    );
  }

  async function handleDelete() {
    if (!confirm(`Delete routine "${name}"?`)) return;
    setError(null);
    // No autosave may land after the delete (it would fail, or worse race it).
    autosave.cancel();
    await runAction(
      () => deleteRoutine(routine.id),
      (message) => {
        autosave.resume();
        setError(message);
      },
      "Delete failed.",
    );
  }

  const runs = supersetRuns(rows.map((r) => r.supersetGroup));

  function renderRow(row: EditorRow, index: number) {
    return (
      <RoutineRow
        key={row.rowKey}
        row={row}
        index={index}
        count={rows.length}
        catalog={catalog}
        superset={supersetSlot(runs, index)}
        open={row.rowKey === openKey}
        onToggle={() => setOpenKey(row.rowKey === openKey ? null : row.rowKey)}
        onPatch={(changes) => patch(index, changes)}
        onExplain={() => setExplaining(row)}
        onSwap={() => setPicker({ mode: "replace", index })}
        onMove={(delta) => move(index, delta)}
        onRemove={() => setRows((prev) => prev.filter((_, i) => i !== index))}
      />
    );
  }

  /** Rows of the list; a superset's rows are one row — a frame holding its
   *  own list, the same frame the live workout draws. */
  function listItems() {
    const items: React.ReactNode[] = [];
    for (let i = 0; i < rows.length; ) {
      const run = runs.find((r) => r.from === i);
      if (!run) {
        items.push(renderRow(rows[i], i));
        i++;
        continue;
      }
      const members = rows.slice(run.from, run.to + 1);
      items.push(
        <li key={`superset-${members[0].rowKey}`} aria-label={`Superset ${run.letter}`} className="px-2 pt-4 pb-2">
          <SupersetFrame letter={run.letter} status={`${Math.max(...members.map((r) => r.sets))} rounds`} className="px-1 pt-2 pb-1">
            <ul className="divide-y divide-border">
              {members.map((row, k) => renderRow(row, run.from + k))}
            </ul>
          </SupersetFrame>
        </li>,
      );
      i = run.to + 1;
    }
    return items;
  }

  return (
    <div>
      <BackLink href="/programs">Plan</BackLink>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Routine name"
          className="min-w-0 flex-[3] basis-72 font-semibold"
        />
        <span className="text-xs text-muted">
          {saveState === "saving" ? "saving…" : saveState === "saved" ? "saved" : ""}
        </span>
        <OverflowMenu
          label="Routine actions"
          size="md"
          items={[
            { label: "Duplicate routine", icon: <CopyIcon size={16} />, onSelect: handleDuplicate },
            { label: "Delete routine", icon: <TrashIcon size={16} />, onSelect: handleDelete, danger: true },
          ]}
        />
        {error && <ErrorText>{error}</ErrorText>}
      </div>
      <Textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes — how to run this routine"
        aria-label="Routine notes"
        className="mt-3 w-full"
      />

      {/* Row edges + dots below are colored by primary muscle group. */}
      {rows.length > 0 && (
        <div className="mt-3">
          <MuscleGroupLegend />
        </div>
      )}

      {rows.length > 0 && (
        <ul className="mt-4 divide-y divide-border overflow-visible rounded-xl border border-border bg-surface">
          {listItems()}
        </ul>
      )}

      <div className="mt-4">
        <Button variant="primary" onClick={() => setPicker({ mode: "add" })}>
          <PlusIcon size={16} /> Add exercise
        </Button>
      </div>

      {/* Floating coverage toggle — sits clear of the mobile tab bar. */}
      <button
        type="button"
        onClick={() => setCoverageOpen(true)}
        className={`fixed bottom-[calc(var(--above-tab-bar)+1rem)] right-4 z-40 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent-strong px-4 text-sm font-semibold text-accent-fg shadow-lg hover:opacity-90 ${FOCUS_RING} md:bottom-6`}
      >
        Coverage
      </button>


      {coverageOpen && (
        <RoutineCoverageSheet catalog={catalog} rows={rows} onClose={() => setCoverageOpen(false)} />
      )}

      {picker && (
        <ExercisePicker
          variants={variants}
          recentKeys={recentKeys}
          onSelect={handlePick}
          onClose={() => setPicker(null)}
          emphasizePattern={
            picker.mode === "replace"
              ? exerciseLookup(catalog).exerciseById.get(
                  rows[picker.index].exerciseId,
                )?.pattern
              : undefined
          }
        />
      )}

      {explaining && (
        <ExerciseInfoSheet
          catalog={catalog}
          exerciseId={explaining.exerciseId}
          modalityId={explaining.modalityId}
          rowNote={explaining.notes}
          onClose={() => setExplaining(null)}
        />
      )}
    </div>
  );
}
