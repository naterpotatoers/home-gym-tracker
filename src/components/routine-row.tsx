"use client";

import { InfoIcon, SwapIcon, TrashIcon } from "@/components/icons";
import { ModalityChip } from "@/components/modality-chip";
import { OverflowMenu } from "@/components/overflow-menu";
import { ConditioningRxFields, StrengthRxFields } from "@/components/routine-rx-fields";
import { SupersetBadge } from "@/components/superset-frame";
import { ColorDot, Tag, Textarea } from "@/components/ui";
import { MUSCLE_GROUP_COLORS, muscleById } from "@/lib/data/muscles";
import { exerciseLookup, type ExerciseCatalog } from "@/lib/exercise-catalog";
import { bandRolesFor } from "@/lib/queries";
import { rxLabel } from "@/lib/session-labels";
import type { RoutineExercise } from "@/lib/types";

/** The exercise's primary muscle-group color — the same hue its dot wears in
 *  the Clients lift table. Null for mobility (no scores on purpose). */
function groupColor(
  catalog: ExerciseCatalog,
  exerciseId: RoutineExercise["exerciseId"],
): string | null {
  const scores = exerciseLookup(catalog).scoresByExercise.get(exerciseId);
  if (!scores || scores.length === 0) return null;
  const top = scores.reduce((a, b) => (b.score > a.score ? b : a));
  const groupId = muscleById.get(top.muscleId)?.groupId;
  return groupId ? MUSCLE_GROUP_COLORS[groupId] : null;
}

/**
 * One exercise in the routine editor: a one-line summary that opens into its
 * prescription fields and notes, with the row's actions (explain, swap, move,
 * remove) in an overflow menu. The editor owns the rows; this only reports
 * what the person asked for.
 */
export function RoutineRow({
  row,
  index,
  count,
  catalog,
  superset,
  open,
  onToggle,
  onPatch,
  onExplain,
  onSwap,
  onMove,
  onRemove,
}: {
  row: RoutineExercise;
  /** 0-based position, and how many rows there are (for move up/down). */
  index: number;
  count: number;
  catalog: ExerciseCatalog;
  /** Its place in a superset ("A2"); undefined when it pairs with nothing —
   *  a label with no partner beside it then shows as unpaired. */
  superset: { letter: string; n: number } | undefined;
  open: boolean;
  onToggle: () => void;
  onPatch: (changes: Partial<RoutineExercise>) => void;
  onExplain: () => void;
  onSwap: () => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const exercise = exerciseLookup(catalog).exerciseById.get(row.exerciseId);
  const name = exercise?.name ?? row.exerciseId;
  const timed = exercise?.metricType === "time";
  const isBike = exercise?.pattern === "conditioning";
  const color = groupColor(catalog, row.exerciseId);
  const bandRoles =
    row.modalityId === "band" ? bandRolesFor(catalog, row.exerciseId, row.modalityId) : [];

  return (
    <li
      // Left edge = primary muscle group (legend above the list).
      className="border-l-4 first:rounded-tl-xl last:rounded-bl-xl"
      style={{ borderLeftColor: color ?? "transparent" }}
    >
      <div className="flex items-center gap-1 pr-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md px-2 py-1.5 text-left hover:bg-current/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60"
        >
          <span className="w-5 font-mono text-xs text-muted">{index + 1}.</span>
          <ColorDot color={color} />
          {superset && <SupersetBadge letter={superset.letter} n={superset.n} />}
          <span className="text-sm font-semibold">{name}</span>
          <ModalityChip modalityId={row.modalityId} />
          {!superset && row.supersetGroup && (
            <Tag title="A superset pairs rows next to each other with the same label">unpaired superset</Tag>
          )}
          <span className="font-mono text-xs text-muted">
            {rxLabel(row, isBike)}
            {row.unilateralMode !== "bilateral" && ` · ${row.unilateralMode.replace("_", " ")}`}
          </span>
          {!open && row.notes && (
            <span className="w-full truncate pl-7 text-xs text-muted">{row.notes}</span>
          )}
        </button>
        <OverflowMenu
          label={`${name} actions`}
          items={[
            { label: "Explain exercise", icon: <InfoIcon size={16} />, onSelect: onExplain },
            { label: "Swap exercise", icon: <SwapIcon size={16} />, onSelect: onSwap },
            { label: "Move up", onSelect: () => onMove(-1), disabled: index === 0 },
            { label: "Move down", onSelect: () => onMove(1), disabled: index === count - 1 },
            {
              label: "Remove",
              icon: <TrashIcon size={16} />,
              danger: true,
              onSelect: () => {
                if (confirm(`Remove ${name} from the routine?`)) onRemove();
              },
            },
          ]}
        />
      </div>

      {open && (
        <div className="space-y-3 px-3 pb-3 pl-9 pt-1 text-sm">
          {isBike ? (
            <ConditioningRxFields row={row} onPatch={onPatch} />
          ) : (
            <StrengthRxFields row={row} timed={timed} bandRoles={bandRoles} onPatch={onPatch} />
          )}
          <Textarea
            value={row.notes}
            onChange={(e) => onPatch({ notes: e.target.value })}
            className="w-full"
            placeholder="Notes"
            aria-label="Notes"
          />
        </div>
      )}
    </li>
  );
}
