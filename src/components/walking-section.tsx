"use client";

import { useState } from "react";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { FeltChips } from "@/components/effort-picker";
import { Button, ErrorText, Field, Input, Tag, Textarea } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { WeeklyBars } from "@/components/weekly-bars";
import { deleteWalk, logWalk } from "@/lib/actions/walks";
import type { SessionCondition } from "@/lib/types";
import type { WalkerSummary, WalkLogWeek, WalkView } from "@/lib/walking";

/** Weeks of the full log shown before "Show older". */
const LOG_WEEKS_SHOWN = 8;

/**
 * One person's walks, on their Clients › Cardio tab: this week's tally,
 * weekly minutes, then every walk grouped by week. Time is the measure —
 * miles appear only on the walks that recorded them, and there is no pace.
 * Logging lives in the tab's log bar (LogWalkForm). Styled as a page Section.
 */
export function WalkingSection({
  summary,
  log,
}: {
  summary: WalkerSummary;
  /** Every walk by week, newest first. */
  log: WalkLogWeek[];
}) {
  const [showOlder, setShowOlder] = useState(false);
  const weeksShown = showOlder ? log : log.slice(0, LOG_WEEKS_SHOWN);

  return (
    <section className="mt-10">
      <h2 className="mb-3 border-b border-border pb-1 text-lg font-semibold">Walking</h2>
      <p className="text-sm">
        This week: <span className="font-mono">{summary.week ?? "no walks yet"}</span>
      </p>
      <WeeklyBars
        weeks={summary.weekly.map((w) => ({ label: w.label, value: w.minutes }))}
        ariaLabel={`Weekly walking minutes, last ${summary.weekly.length} weeks`}
        decimals={0}
      />
      <p className="mt-1 text-[11px] text-muted">Minutes walked per week.</p>
      <div className="mt-4 space-y-4">
        {weeksShown.map((week) => (
          <div key={week.weekStart}>
            <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border pb-0.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>{week.label}</span>
              <span className="font-mono normal-case tracking-normal text-foreground">{week.tally}</span>
            </h3>
            <WalkList walks={week.walks} />
          </div>
        ))}
        {log.length > LOG_WEEKS_SHOWN && (
          <Button size="sm" variant="ghost" onClick={() => setShowOlder((v) => !v)} aria-expanded={showOlder}>
            {showOlder ? "Show fewer weeks" : `Show ${log.length - LOG_WEEKS_SHOWN} older weeks`}
          </Button>
        )}
      </div>
    </section>
  );
}

/** One walk per row: day, minutes, miles when recorded, how it felt; a note
 *  gets its own line. */
function WalkList({ walks }: { walks: WalkView[] }) {
  return (
    <ul className="divide-y divide-border text-sm">
      {walks.map((walk) => (
        <li key={walk.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 py-1">
          <span className="w-24 shrink-0 text-muted">{walk.dayLabel}</span>
          <span className="font-mono">{walk.minutes}</span>
          {walk.miles && <span className="font-mono text-muted">{walk.miles}</span>}
          {walk.felt && <Tag size="sm">felt {walk.felt}</Tag>}
          <ConfirmDeleteButton
            action={deleteWalk.bind(null, walk.id)}
            confirmText={`Delete the ${walk.minutes} walk on ${walk.dayLabel}?`}
            ariaLabel={`Delete the ${walk.minutes} walk on ${walk.dayLabel}`}
            className="ml-auto text-danger-text"
          />
          {walk.notes && <p className="basis-full pb-1 text-xs text-muted">{walk.notes}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * The "Log walk" form, opened from the Cardio tab's log bar: the day, how
 * many minutes, and — only if known — the miles, how it felt and a note.
 * Miles start at the last walk's distance (the same loop most days); clear
 * the box when it isn't known.
 */
export function LogWalkForm({
  clientId,
  today,
  lastMiles,
  onDone,
}: {
  clientId: string;
  today: string;
  /** The person's last walk's distance, or null when it had none. */
  lastMiles: number | null;
  onDone: () => void;
}) {
  const { error, pending, onSubmit } = useFormAction(logWalk, { onSuccess: onDone });
  const [felt, setFelt] = useState<SessionCondition | null>(null);
  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-[11rem_7rem_9rem]"
    >
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="felt" value={felt ?? ""} />
      <div className="col-span-full sm:col-span-1">
        <Field label="Date">
          <Input type="date" name="date" defaultValue={today} max={today} required />
        </Field>
      </div>
      <Field label="Minutes">
        <Input name="minutes" inputMode="numeric" placeholder="45" required />
      </Field>
      <Field label="Miles (if known)">
        <Input name="miles" inputMode="decimal" placeholder="—" defaultValue={lastMiles ?? ""} />
      </Field>
      <div className="col-span-full flex flex-col gap-1">
        <span className="text-[11px] uppercase tracking-wide text-muted">How it felt (optional)</span>
        <FeltChips value={felt} onChange={setFelt} label="How the walk felt" />
      </div>
      <div className="col-span-full">
        <Field label="Notes (optional)">
          <Textarea name="notes" placeholder="Route, weather, how the knees were…" />
        </Field>
      </div>
      <div className="col-span-full flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save walk"}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}
