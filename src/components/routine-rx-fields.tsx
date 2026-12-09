"use client";

import { useState } from "react";
import { PiecePicker } from "@/components/piece-picker";
import { FOCUS_RING, Select, StepperInput } from "@/components/ui";
import { EMPTY_TARGET, parseIntervalScheme, pieceSeconds } from "@/lib/conditioning";
import { mmss } from "@/lib/periods";
import { estimatedMinutes } from "@/lib/routine-time";
import type { BandRole, ConditioningTarget, RoutineExercise, UnilateralMode } from "@/lib/types";
import { UNILATERAL_MODES } from "@/lib/validate";

/**
 * The prescription fields of one open routine row: a bike row's pieces and
 * target, or a strength row's sets / reps / rest and its trim (RIR, superset,
 * mode, band role). Stateless apart from the reps Single|Range toggle — the
 * editor owns the rows.
 */

type RowPatch = (changes: Partial<RoutineExercise>) => void;

/** A field in the open row: small label over its control, like the Reps
 *  cell's label row. Fields bottom-align, so controls share a baseline. */
export function Captioned({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="text-[10px] uppercase tracking-wide text-muted">{label}</span>
      {children}
    </span>
  );
}

/** A bike row (Echo Bike): pieces, the piece (a console preset, a custom
 *  interval or steady minutes), rest, and the default target — on intervals
 *  the watts to hold in the work bouts. The target is where everyone starts;
 *  each person's own target then carries over from their last piece, so set
 *  it for the least-conditioned person you'd run it with. */
export function ConditioningRxFields({
  row,
  onPatch,
}: {
  row: RoutineExercise;
  onPatch: RowPatch;
}) {
  const target = row.conditioning ?? EMPTY_TARGET;
  const interval = parseIntervalScheme(target.intervalScheme) !== null;
  const patchTarget = (changes: Partial<ConditioningTarget>) =>
    onPatch({ conditioning: { ...target, ...changes } });
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Captioned label="Pieces">
          <StepperInput integer size="sm" value={row.sets} min={1} max={10} onChange={(v) => onPatch({ sets: v ?? 1 })} label="pieces" className="w-12" />
        </Captioned>
        <PiecePicker
          scheme={target.intervalScheme}
          steadySeconds={row.durationSeconds}
          onChange={({ intervalScheme, steadySeconds }) =>
            onPatch({ conditioning: { ...target, intervalScheme }, durationSeconds: steadySeconds })
          }
          size="sm"
          Field={Captioned}
        />
        <Captioned label="Rest between (s)">
          <StepperInput integer size="sm" value={row.restSeconds} min={0} step={15} onChange={(v) => onPatch({ restSeconds: v ?? 0 })} label="rest" className="w-14" />
        </Captioned>
      </div>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Captioned label={interval ? "Target watts (work bouts)" : "Target avg watts"}>
          <StepperInput integer size="sm" value={target.targetWatts} min={0} max={2000} step={5} onChange={(v) => patchTarget({ targetWatts: v || null })} label="target watts" className="w-16" />
        </Captioned>
        <Captioned label={interval ? "Target RPM (work bouts)" : "Target RPM"}>
          <StepperInput integer size="sm" value={target.targetRpm} min={0} max={250} onChange={(v) => patchTarget({ targetRpm: v || null })} label="target RPM" className="w-14" />
        </Captioned>
      </div>
      <p className="text-xs text-muted">
        <span className="font-mono text-foreground">
          {row.sets} × {mmss(pieceSeconds(row))} ≈ {estimatedMinutes([row])} min
        </span>{" "}
        with rest. Everyone starts at this target; after that each person&apos;s own carries over from
        their last piece.{" "}
        {interval
          ? "Raise it on their card when the work bouts get easy."
          : "A steady target goes up a notch after they hit it twice in a row."}
      </p>
    </>
  );
}

/** Target-reps cell: a single stepper by default (always the initial mode), a
 *  compact min–max line when toggled to range — a row already prescribing a
 *  genuine range stays in range mode so the data is never hidden. The
 *  Single|Range segmented toggle lives in the label row; the two range ends
 *  drag each other so min ≤ max always holds. */
function RepTargets({
  row,
  onPatch,
}: {
  row: RoutineExercise;
  onPatch: RowPatch;
}) {
  const isRange =
    row.repMin !== null && row.repMax !== null && row.repMin !== row.repMax;
  const [rangeMode, setRangeMode] = useState(false);
  const showRange = rangeMode || isRange;

  const segment = (active: boolean) =>
    `min-h-9 cursor-pointer px-2 text-[11px] pointer-coarse:min-h-11 pointer-coarse:px-3 ${FOCUS_RING} focus-visible:ring-inset ${
      active
        ? "font-semibold text-accent-text ring-1 ring-inset ring-accent"
        : "text-muted hover:bg-current/5 hover:text-foreground"
    }`;

  return (
    <span className="flex flex-col items-start gap-1">
      <span className="flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-wide text-muted">Reps</span>
        <span className="inline-flex overflow-hidden rounded-md border border-border-strong bg-surface">
          <button
            type="button"
            onClick={() => {
              setRangeMode(false);
              if (isRange) onPatch({ repMin: row.repMax, repMax: row.repMax });
            }}
            aria-pressed={!showRange}
            className={segment(!showRange)}
          >
            Single
          </button>
          <button
            type="button"
            onClick={() => setRangeMode(true)}
            aria-pressed={showRange}
            className={`border-l border-border-strong ${segment(showRange)}`}
          >
            Range
          </button>
        </span>
      </span>
      {showRange ? (
        <div className="flex items-center gap-1">
          <StepperInput integer
            size="sm"
            value={row.repMin}
            min={1}
            onChange={(v) =>
              onPatch({
                repMin: v,
                repMax: v !== null && row.repMax !== null && v > row.repMax ? v : row.repMax,
              })
            }
            label="minimum reps"
            className="w-12"
          />
          <span className="text-muted">–</span>
          <StepperInput integer
            size="sm"
            value={row.repMax}
            min={1}
            onChange={(v) =>
              onPatch({
                repMax: v,
                repMin: v !== null && row.repMin !== null && v < row.repMin ? v : row.repMin,
              })
            }
            label="maximum reps"
            className="w-12"
          />
        </div>
      ) : (
        <StepperInput integer
          size="sm"
          value={row.repMax ?? row.repMin}
          min={1}
          onChange={(v) => onPatch({ repMin: v, repMax: v })}
          label="reps"
          className="w-14"
        />
      )}
    </span>
  );
}

/** A strength (or timed) row: sets · reps or seconds · rest, then the trim —
 *  target RIR, superset label, unilateral mode and, when the variant allows
 *  both, the band's role. */
export function StrengthRxFields({
  row,
  timed,
  bandRoles,
  onPatch,
}: {
  row: RoutineExercise;
  /** The exercise is measured in seconds, not reps. */
  timed: boolean;
  /** The band roles this variant allows (asked only when there are two). */
  bandRoles: readonly BandRole[];
  onPatch: RowPatch;
}) {
  return (
    <>
      {/* Prescription: sets · reps (or seconds) · rest */}
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Captioned label="Sets">
          <StepperInput integer size="sm" value={row.sets} min={1} onChange={(v) => onPatch({ sets: v ?? 1 })} label="sets" className="w-12" />
        </Captioned>
        {timed ? (
          <Captioned label="Seconds">
            <StepperInput integer size="sm" value={row.durationSeconds} min={5} step={5} onChange={(v) => onPatch({ durationSeconds: v })} label="seconds" className="w-14" />
          </Captioned>
        ) : (
          <RepTargets row={row} onPatch={onPatch} />
        )}
        <Captioned label="Rest (s)">
          <StepperInput integer size="sm" value={row.restSeconds} min={0} step={15} onChange={(v) => onPatch({ restSeconds: v ?? 0 })} label="rest" className="w-14" />
        </Captioned>
      </div>
      {/* Trim: RIR · superset · mode · band role */}
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <Captioned label="Target RIR">
          <StepperInput integer size="sm" value={row.targetRir} min={0} max={5} onChange={(v) => onPatch({ targetRir: v })} label="target RIR" className="w-12" />
        </Captioned>
        <Captioned label="Superset">
          {/* Adjacent exercises sharing a label run interleaved
              (A1 B1 A2 B2…) with no rest inside the pair. */}
          <Select
            size="sm"
            value={row.supersetGroup ?? ""}
            onChange={(e) => onPatch({ supersetGroup: e.target.value || null })}
            aria-label="Superset"
          >
            <option value="">—</option>
            {row.supersetGroup && !["A", "B", "C"].includes(row.supersetGroup) && (
              <option value={row.supersetGroup}>{row.supersetGroup}</option>
            )}
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
          </Select>
        </Captioned>
        <Captioned label="Mode">
          <Select
            size="sm"
            value={row.unilateralMode}
            onChange={(e) => onPatch({ unilateralMode: e.target.value as UnilateralMode })}
            aria-label="Mode"
          >
            {UNILATERAL_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {mode.replace("_", " ")}
              </option>
            ))}
          </Select>
        </Captioned>
        {bandRoles.length > 1 && (
          <Captioned label="Band role">
            <Select
              size="sm"
              value={row.bandRole ?? ""}
              onChange={(e) => onPatch({ bandRole: e.target.value as RoutineExercise["bandRole"] })}
              aria-label="Band role"
            >
              {bandRoles.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </Select>
          </Captioned>
        )}
      </div>
    </>
  );
}
