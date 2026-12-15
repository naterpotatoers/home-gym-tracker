"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExerciseInfoSheet } from "@/components/exercise-info-sheet";
import { InfoIcon, PlusIcon, SwapIcon, TrashIcon } from "@/components/icons";
import { ModalityChip } from "@/components/modality-chip";
import { OverflowMenu } from "@/components/overflow-menu";
import { ConditioningSetRow } from "@/components/conditioning-set-row";
import { SetRow } from "@/components/set-row";
import { SupersetBadge, SupersetFrame } from "@/components/superset-frame";
import { Button, FOCUS_RING, Tag } from "@/components/ui";
import type { SessionFlow, SetEditor } from "@/components/use-session-flow";
import { lastComparable, type BikePast } from "@/lib/conditioning-history";
import { exerciseLookup, variantKey, type ExerciseCatalog } from "@/lib/exercise-catalog";
import { variantOf } from "@/lib/modality";
import { mmss, shortDayLabel } from "@/lib/periods";
import type { StallHint } from "@/lib/progression";
import type { VariantSessionSummary } from "@/lib/progress";
import {
  blockPrescription,
  blockRxLine,
  blockStall,
  blockSupersetLabel,
  completedCount,
  stallChipLabel,
  supersetCue,
  supersetRound,
  supersetRuns,
  supersetSlot,
  upcomingFoldIndex,
} from "@/lib/session-labels";
import type { Block } from "@/lib/set-blocks";
import type { BandRole, Exercise, RoutineExercise, SetLog } from "@/lib/types";
import { isBikeWarmupBlock } from "@/lib/warmup";

/** The rest countdown / "ready" status pair — same chips on the solo runner's
 *  header and each group-board card. The countdown stands alone in the rest
 *  colour (a number counting down is a rest); screen readers hear "rest". */
export function RestReadyChips({ flow }: { flow: SessionFlow }) {
  return (
    <>
      {flow.resting && flow.restSecondsLeft !== null && (
        <span className="font-mono text-xs font-semibold text-warning-text">
          <span className="sr-only">rest </span>
          {mmss(flow.restSecondsLeft)}
        </span>
      )}
      {flow.ready && (
        <span className="text-xs font-semibold text-success-text">ready</span>
      )}
    </>
  );
}

/**
 * The session as a list you work down — shared by the solo runner and each
 * group-board card: finished blocks collapse into checked rows, the current
 * block is expanded in place (big name, last time's sets, one-line set rows
 * with the active one open for LOG), the next block waits below and the rest
 * fold into one "Later: …" row. Tapping any collapsed row — including a
 * finished one — opens it for edits, so a wrong weight logged three
 * exercises ago is two taps away. A superset's exercises sit inside one
 * labelled frame (SupersetFrame) with their A1/A2 slots, and the current one
 * says what LOG leads to: the partner, or the round's rest.
 */
export function SessionBlockList({
  editor,
  flow,
  prescriptions,
  catalog,
  history = {},
  bikeHistory = [],
  stalls = {},
  dense = false,
  onReplace,
  onAdd,
}: {
  editor: SetEditor;
  flow: SessionFlow;
  prescriptions: readonly RoutineExercise[];
  catalog: ExerciseCatalog;
  /** Recent completed sessions per "exerciseId|modalityId" (this session
   *  excluded) — the expanded block's "Last" line. */
  history?: Record<string, VariantSessionSummary[]>;
  /** This person's past bike pieces, newest first (this session excluded) —
   *  each bike card picks its like-for-like "Last" ride from it. */
  bikeHistory?: readonly BikePast[];
  /** Lifts with no progress in 3+ weeks, per "exerciseId|modalityId". */
  stalls?: Record<string, StallHint>;
  /** Tighter set rows for the group board's cards. */
  dense?: boolean;
  onReplace: (block: Block) => void;
  onAdd: () => void;
}) {
  const { current, currentBlock, shownKey, supersets, upNextId } = flow;
  const { exerciseById } = exerciseLookup(catalog);
  const keyOf = (b: Block) => variantKey(b.exerciseId, b.modalityId);
  // A tapped row stays open until the cursor moves (a LOG advances
  // it); then the new current set is the active one again.
  const [picked, setPicked] = useState<{ cursor: string | undefined; id: string } | null>(null);
  const activeSetId = picked && picked.cursor === current?.id ? picked.id : current?.id;
  const [showLater, setShowLater] = useState(false);
  const [explaining, setExplaining] = useState<{ block: Block; rowNote: string } | null>(null);

  const blocks = editor.blocks;
  const nameOf = (b: Block) => exerciseById.get(b.exerciseId)?.name ?? b.exerciseId;
  const supersetLabels = blocks.map((b) => blockSupersetLabel(supersets, b));
  // Over every block, not just the shown ones: letters stay put when
  // "Later" opens.
  const runs = supersetRuns(supersetLabels);
  const runIndexOf = (i: number) => runs.findIndex((r) => i >= r.from && i <= r.to);
  const cue = supersetCue(runs, blocks, current?.id, upNextId);
  const foldAt = showLater
    ? null
    : upcomingFoldIndex(
        supersetLabels,
        currentBlock ? blocks.indexOf(currentBlock) : -1,
        blocks.findIndex((b) => b.key === shownKey),
      );
  const shownBlocks = foldAt === null ? blocks : blocks.slice(0, foldAt);
  const laterFrom = shownBlocks.length;
  const laterBlocks = blocks.slice(laterFrom);
  // Superset partners in the folded row join with an accent "+".
  const laterNames = laterBlocks.slice(0, 3).map((b, k) => {
    const i = laterFrom + k;
    const paired = k > 0 && runIndexOf(i) >= 0 && runIndexOf(i) === runIndexOf(i - 1);
    return (
      <span key={b.key}>
        {paired ? (
          <span className="font-bold text-accent-text">
            {" + "}
            <span className="sr-only">superset with </span>
          </span>
        ) : (
          k > 0 && " · "
        )}
        {nameOf(b)}
      </span>
    );
  });

  const renderBlock = (block: Block, index: number) => (
    <SessionBlock
      key={block.key}
      block={block}
      exercise={exerciseById.get(block.exerciseId)}
      bandRoles={variantOf(catalog, block)?.bandRoles ?? []}
      rx={blockPrescription(prescriptions, block)}
      stall={blockStall(block, stalls)}
      lastSessions={history[keyOf(block)] ?? []}
      bikeHistory={bikeHistory}
      superset={supersetSlot(runs, index)}
      cue={
        block !== currentBlock || cue === null
          ? undefined
          : cue.kind === "partner"
            ? `Next: ${nameOf(blocks[cue.blockIndex])} — no rest`
            : `Next: rest, then round ${cue.round}`
      }
      isCurrent={block === currentBlock}
      isExpanded={block.key === shownKey}
      activeSetId={activeSetId}
      dense={dense}
      editor={editor}
      flow={flow}
      onPickSet={(id) => setPicked({ cursor: current?.id, id })}
      onExplain={(rowNote) => setExplaining({ block, rowNote })}
      onReplace={() => onReplace(block)}
    />
  );

  // Solo blocks are rows of the list; a superset's blocks are one row — a
  // frame holding its own list (the fold never splits a superset).
  const items: React.ReactNode[] = [];
  for (let i = 0; i < shownBlocks.length; ) {
    const run = runs.find((r) => r.from === i);
    if (!run) {
      items.push(renderBlock(shownBlocks[i], i));
      i++;
      continue;
    }
    const end = Math.min(run.to, shownBlocks.length - 1);
    const { round, rounds, done } = supersetRound(blocks.slice(run.from, run.to + 1), current?.id);
    items.push(
      <li
        key={`superset-${blocks[run.from].key}`}
        aria-label={`Superset ${run.letter}`}
        className="mt-4 mb-3 first:mt-2.5 last:mb-0"
      >
        <SupersetFrame
          letter={run.letter}
          status={done ? "✓ done" : round !== null ? `round ${round} of ${rounds}` : `${rounds} rounds`}
          className="px-1.5 pt-3.5 pb-1.5"
        >
          <ul className="space-y-1.5">
            {blocks.slice(run.from, end + 1).map((block, k) => renderBlock(block, run.from + k))}
          </ul>
        </SupersetFrame>
      </li>,
    );
    i = end + 1;
  }

  return (
    <>
      {/* A size container — set rows lay out by the card's width. */}
      <ul className="@container space-y-1.5">
        {items}
        {laterBlocks.length > 0 && (
          <li className="rounded-lg border border-border bg-surface-alt px-2">
            <button
              type="button"
              onClick={() => setShowLater(true)}
              aria-label={`Show ${laterBlocks.length} later exercises`}
              className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-1 text-left text-sm text-muted hover:bg-current/5 ${FOCUS_RING}`}
            >
              <span className="shrink-0 text-xs font-semibold uppercase tracking-wide">Later</span>
              <span className="min-w-0 truncate">{laterNames}</span>
              {laterBlocks.length > 3 && (
                <span className="shrink-0 font-mono text-xs">+{laterBlocks.length - 3}</span>
              )}
            </button>
          </li>
        )}
      </ul>

      <div className="mt-1">
        <Button size="sm" variant="ghost" onClick={onAdd}>
          <PlusIcon size={14} /> Add exercise
        </Button>
      </div>

      {explaining && (
        <ExerciseInfoSheet
          catalog={catalog}
          exerciseId={explaining.block.exerciseId}
          modalityId={explaining.block.modalityId}
          rowNote={explaining.rowNote}
          onClose={() => setExplaining(null)}
        />
      )}

      {!current &&
        (editor.sets.some((s) => !s.completed) ? (
          <p className="mt-2 text-sm text-muted">
            Nothing ahead — tap a skipped exercise to log it, or finish below.
          </p>
        ) : (
          <p className="mt-2 text-sm text-success-text">All sets done — finish below.</p>
        ))}
    </>
  );
}

/**
 * One exercise in the list. Collapsed: a checked/progress row that opens on
 * tap. Expanded: the name (big when it's the current block), its tags, the
 * ⋯ menu, the rx line, last time's sets, a stall callout, and the editable
 * set rows. The bike warm-up is labelled and gets its own rx line; bike
 * blocks have no "Last" chips — each bike card shows its own last ride.
 */
function SessionBlock({
  block,
  exercise,
  bandRoles,
  rx,
  stall,
  lastSessions,
  bikeHistory,
  superset,
  cue,
  isCurrent,
  isExpanded,
  activeSetId,
  dense,
  editor,
  flow,
  onPickSet,
  onExplain,
  onReplace,
}: {
  block: Block;
  exercise: Exercise | undefined;
  bandRoles: readonly BandRole[];
  rx: RoutineExercise | undefined;
  stall: StallHint | undefined;
  lastSessions: VariantSessionSummary[];
  bikeHistory: readonly BikePast[];
  /** Its place in a superset ("A2"), when it's in one. */
  superset: { letter: string; n: number } | undefined;
  /** The current block in a superset: what LOG leads to — the partner (no
   *  rest) or the round's rest. */
  cue: string | undefined;
  isCurrent: boolean;
  isExpanded: boolean;
  activeSetId: string | undefined;
  dense: boolean;
  editor: SetEditor;
  flow: SessionFlow;
  onPickSet: (setId: string) => void;
  onExplain: (rowNote: string) => void;
  onReplace: () => void;
}) {
  const name = exercise?.name ?? block.exerciseId;
  const isBike = exercise?.pattern === "conditioning";
  const isWarmup = isBikeWarmupBlock(block);
  const swapping = editor.swapping.has(block.key);
  const stallChip = stall ? stallChipLabel(stall) : null;
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const done = completedCount(block.sets);
  const blockDone = done === block.sets.length;
  const rxLine = blockRxLine(rx, block, isBike);
  const badge = superset && <SupersetBadge letter={superset.letter} n={superset.n} muted={blockDone} />;
  const tags = (
    <>
      {isWarmup && (
        <Tag>warm-up</Tag>
      )}
      {stallChip && (
        <Tag tone="warning" title={stallChip.title}>
          <span aria-hidden>{stallChip.text}</span>
          <span className="sr-only">{stallChip.title}</span>
        </Tag>
      )}
    </>
  );

  // Collapsed exercises are lighter outlined cards so each one reads on its
  // own (zebra stripes blurred together in dark mode); the open one stays on
  // the darker card surface with an edge of its own — the current one in the
  // accent, 2px, since a faint ring vanished on the same-colour card.
  if (!isExpanded) {
    return (
      <li
        aria-label={name}
        aria-current={isCurrent ? "step" : undefined}
        className="rounded-lg border border-border bg-surface-alt px-2"
      >
        <button
          type="button"
          onClick={() => flow.tapBlock(block)}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-1 text-left text-sm hover:bg-current/5 ${FOCUS_RING} ${
            blockDone ? "text-muted" : ""
          }`}
        >
          {badge}
          <span className={`font-mono text-xs ${blockDone ? "text-success-text" : "text-muted"}`}>
            {blockDone ? "✓" : `${done}/${block.sets.length} sets`}
          </span>
          <span className={`truncate ${blockDone ? "line-through decoration-current/40" : ""}`}>{name}</span>
          {tags}
        </button>
      </li>
    );
  }

  const current = flow.current;
  return (
    <li
      // Named + aria-current so assistive tech (and the e2e page objects)
      // can find "the current exercise" without knowing the layout.
      aria-label={name}
      aria-current={isCurrent ? "step" : undefined}
      className={`rounded-lg bg-surface px-2 py-2 ${
        isCurrent ? "border-2 border-accent" : "border border-border-strong"
      }`}
    >
      {/* Expanded header — tap collapses a manually opened block */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => !isCurrent && flow.collapseExpanded()}
          className={`flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 rounded-md text-left ${FOCUS_RING} ${
            isCurrent ? "cursor-default" : "cursor-pointer"
          }`}
        >
          {badge}
          <h3 className={isCurrent ? "text-xl font-bold tracking-tight" : "text-base font-semibold"}>{name}</h3>
          <ModalityChip modalityId={block.modalityId} />
          {tags}
          {blockDone && <span className="font-mono text-xs text-success-text">✓ done</span>}
          {!isCurrent && <span className="text-xs text-muted">▴</span>}
        </button>
        {swapping && (
          <span role="status" className="shrink-0 px-2 text-xs text-muted">
            Swapping…
          </span>
        )}
        {isCurrent && !blockDone && !swapping && (
          // Visible, one tap: the warm-up just goes; a lift stays listed as
          // skipped (tap it to come back).
          <Button
            variant="ghost"
            onClick={() => flow.skipBlock(block)}
            aria-label={isWarmup ? "Skip warm-up" : `Skip ${name}`}
            className="shrink-0 px-3"
          >
            {isWarmup ? "Skip warm-up" : "Skip"}
          </Button>
        )}
        <OverflowMenu
          label={`${exercise?.name ?? "Exercise"} actions`}
          items={[
            {
              label: "Explain exercise",
              icon: <InfoIcon size={16} />,
              onSelect: () => onExplain(isWarmup ? "" : (rx?.notes ?? "")),
            },
            { label: "Swap exercise", icon: <SwapIcon size={16} />, onSelect: onReplace, disabled: swapping },
            {
              label: "Remove from session",
              icon: <TrashIcon size={16} />,
              danger: true,
              onSelect: () => setConfirmingRemove(true),
            },
          ]}
        />
      </div>
      {confirmingRemove && (
        <ConfirmDialog
          title={`Remove ${name}${isWarmup ? " warm-up" : ""}?`}
          body={
            done > 0
              ? `Its ${done} logged ${done === 1 ? "set is" : "sets are"} deleted too.`
              : "It comes out of this session only — the routine is unchanged."
          }
          confirmLabel="Remove"
          onConfirm={() => flow.removeBlockKeepingCursor(block)}
          onClose={() => setConfirmingRemove(false)}
        />
      )}
      {rxLine && <p className="mt-0.5 text-xs text-muted">{rxLine}</p>}
      {/* restAfterLog: no rest between partners, the row's rest per round. */}
      {isCurrent && cue && <p className="mt-1 text-sm font-semibold text-accent-text">{cue}</p>}

      {/* A bike card carries its own like-for-like "Last" line. */}
      {!isBike && <LastTime sessions={lastSessions} />}

      {/* Editable sets */}
      <div className="mt-1.5">
        {block.sets.map((set) => {
          const rowProps = {
            set,
            dense,
            onChange: (changes: Partial<SetLog>) => editor.patchSet(set.id, changes),
            onLog: ({ relog }: { relog: boolean }) =>
              relog
                ? flow.logSet(set.id, { rest: false })
                : set.id === current?.id
                  ? flow.logCurrent()
                  : flow.logSet(set.id),
            onRemove: () => flow.removeSetKeepingCursor(set.id),
            active: set.id === activeSetId,
            onActivate: () => onPickSet(set.id),
            logDisabled: editor.busy,
          };
          return isBike ? (
            <ConditioningSetRow key={set.id} {...rowProps} last={lastComparable(bikeHistory, set)} />
          ) : (
            <SetRow
              key={set.id}
              {...rowProps}
              metricType={exercise?.metricType ?? "reps"}
              bandRoles={bandRoles}
            />
          );
        })}
        <Button size="sm" variant="ghost" onClick={() => editor.addSet(block)}>
          <PlusIcon size={14} /> {isBike ? "Add piece" : "Add set"}
        </Button>
      </div>
    </li>
  );
}

/** "Last · Oct 16  135×10 135×10 135×8 F" — every working set from the most
 *  recent completed session of this variant; an inline "earlier" toggle at
 *  the end of the line reveals older ones. */
function LastTime({ sessions }: { sessions: VariantSessionSummary[] }) {
  const [showEarlier, setShowEarlier] = useState(false);
  if (sessions.length === 0) return null;
  const chips = (s: VariantSessionSummary) =>
    s.sets.map((set, i) => (
      <span key={i} className="rounded bg-current/10 px-1.5 py-0.5 font-mono text-xs">
        {set}
      </span>
    ));
  const [last, ...earlier] = sessions;
  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-0.5 text-xs text-muted">Last · {shortDayLabel(last.date)}</span>
        {chips(last)}
        {earlier.length > 0 && (
          <button
            type="button"
            onClick={() => setShowEarlier((v) => !v)}
            aria-expanded={showEarlier}
            className={`inline-flex min-h-9 cursor-pointer items-center rounded-md px-1.5 text-xs text-muted hover:bg-current/5 ${FOCUS_RING} pointer-coarse:min-h-11`}
          >
            {showEarlier ? "less ▴" : "earlier ▾"}
          </button>
        )}
      </div>
      {showEarlier &&
        earlier.map((s) => (
          <div key={s.sessionId} className="flex flex-wrap items-center gap-1">
            <span className="mr-0.5 text-xs text-muted">{shortDayLabel(s.date)}</span>
            {chips(s)}
          </div>
        ))}
    </div>
  );
}
