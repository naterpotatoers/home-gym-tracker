"use client";

import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Button, ErrorText, Field, Input, Select } from "@/components/ui";
import { deleteRun, logRun, syncGarmin, syncStrava } from "@/lib/actions/runs";
import { plural } from "@/lib/format";
import {
  RUN_KIND_LABELS,
  RUN_KINDS,
  RUN_SOURCE_LABELS,
  type RunLogWeek,
  type RunnerSummary,
  type RunView,
} from "@/lib/running";
import { useFormAction } from "@/components/use-form-action";
import { WeeklyBars } from "@/components/weekly-bars";

/** Weeks of the full log shown before "Show older". */
const LOG_WEEKS_SHOWN = 8;

/**
 * One person's running, on their Clients › Cardio tab: this week's tally,
 * weekly miles, every run grouped by week, and a Strava/Garmin sync (that
 * source's athlete only — auto on open, at most every 30 minutes). Imported
 * runs show their source and can't be deleted here; hand-logging lives in
 * the tab's log bar (LogRunForm). Styled as a page Section.
 */
export function RunningSection({
  runner,
  log,
}: {
  runner: RunnerSummary;
  /** Every run by week, newest first. */
  log: RunLogWeek[];
}) {
  const [showOlder, setShowOlder] = useState(false);
  const weeksShown = showOlder ? log : log.slice(0, LOG_WEEKS_SHOWN);

  return (
    <section className="mt-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-border pb-1">
        <h2 className="text-lg font-semibold">Running</h2>
        <div className="flex items-center gap-1">
          {runner.syncSources.map((source) =>
            source === "manual" ? null : <SourceSync key={source} source={source} />,
          )}
        </div>
      </div>

      {log.length === 0 ? (
        <p className="text-sm text-muted">No runs yet — sync above, or log one at the top.</p>
      ) : (
        <>
          <p className="text-sm">
            This week: <span className="font-mono">{plural(runner.weekRuns, "run")}</span> ·{" "}
            <span className="font-mono">{runner.weekMiles}</span>
          </p>
          <WeeklyBars
            weeks={runner.weekly.map((w) => ({ label: w.label, value: w.miles }))}
            ariaLabel={`Weekly miles, last ${runner.weekly.length} weeks`}
            decimals={1}
          />
          <div className="mt-4 space-y-4">
            {weeksShown.map((week) => (
              <div key={week.weekStart}>
                <h3 className="flex items-baseline justify-between border-b border-border pb-0.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  <span>{week.label}</span>
                  <span className="font-mono normal-case tracking-normal text-foreground">
                    {plural(week.runs.length, "run")} · {week.miles}
                  </span>
                </h3>
                <RunList runs={week.runs} />
              </div>
              ))}
              {log.length > LOG_WEEKS_SHOWN && (
                <Button size="sm" variant="ghost" onClick={() => setShowOlder((v) => !v)} aria-expanded={showOlder}>
                  {showOlder ? "Show fewer weeks" : `Show ${log.length - LOG_WEEKS_SHOWN} older weeks`}
                </Button>
              )}
          </div>
        </>
      )}
    </section>
  );
}

/** One line per run: day, kind, miles, time, pace, HR, name, source. */
function RunList({ runs }: { runs: RunView[] }) {
  return (
    <ul className="divide-y divide-border text-sm">
      {runs.map((run) => (
        <li key={run.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 py-1">
          <span className="w-24 shrink-0 text-muted">{run.dayLabel}</span>
          <span
            className={`rounded px-1.5 py-0.5 text-xs ${
              run.kind === "easy" ? "bg-current/10" : "bg-accent-soft text-accent-text"
            }`}
          >
            {run.kindLabel}
          </span>
          <span className="font-mono">{run.miles}</span>
          <span className="font-mono text-muted">{run.time}</span>
          <span className="font-mono">{run.pace}</span>
          {run.heartRate !== null && <span className="font-mono text-xs text-muted">♥ {run.heartRate}</span>}
          {run.name && <span className="truncate text-xs text-muted">{run.name}</span>}
          {run.source !== "manual" && (
            <span className="text-[10px] uppercase tracking-wide text-muted">{RUN_SOURCE_LABELS[run.source]}</span>
          )}
          {run.source === "manual" && (
            <ConfirmDeleteButton
              action={deleteRun.bind(null, run.id)}
              confirmText={`Delete the ${run.miles} run on ${run.dayLabel}?`}
              ariaLabel={`Delete the ${run.miles} run on ${run.dayLabel}`}
              className="ml-auto text-danger-text"
            />
          )}
        </li>
      ))}
    </ul>
  );
}

const AUTO_SYNC_MS = 30 * 60 * 1000;
const SYNC = { strava: syncStrava, garmin: syncGarmin } as const;

/** Sync button; also syncs once on open when the last sync is >30 min old. */
function SourceSync({ source }: { source: keyof typeof SYNC }) {
  const syncKey = `${source}-last-sync`;
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const ran = useRef(false);

  const sync = (auto: boolean) =>
    start(async () => {
      const result = await SYNC[source]();
      if ("error" in result) {
        setMessage(result.error);
        return;
      }
      try {
        localStorage.setItem(syncKey, String(Date.now()));
      } catch {
        // storage blocked — auto-sync just runs again next time
      }
      if (!auto || result.imported > 0) {
        setMessage(result.imported > 0 ? `Imported ${plural(result.imported, "run")}.` : "Up to date.");
      }
    });

  // An Effect Event: reads the latest props without making them deps.
  const autoSync = useEffectEvent(() => {
    let last = 0;
    try {
      last = Number(localStorage.getItem(syncKey) ?? 0);
    } catch {
      // storage blocked — treat as never synced
    }
    if (Date.now() - last > AUTO_SYNC_MS) sync(true);
  });
  useEffect(() => {
    if (ran.current) return; // StrictMode double-mount
    ran.current = true;
    autoSync();
  }, []);

  return (
    <span className="flex items-center gap-2">
      {message && <span className="text-xs text-muted">{message}</span>}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => sync(false)}>
        {pending ? "Syncing…" : `Sync ${RUN_SOURCE_LABELS[source]}`}
      </Button>
    </span>
  );
}

/** The hand-log form: miles + moving time. Opened from the Cardio tab's
 *  log bar. */
export function LogRunForm({
  clientId,
  today,
  onDone,
}: {
  clientId: string;
  today: string;
  onDone: () => void;
}) {
  const { error, pending, onSubmit } = useFormAction(logRun, { onSuccess: onDone });
  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-[11rem_6rem_7rem_9rem]"
    >
      <input type="hidden" name="clientId" value={clientId} />
      <Field label="Date">
        <Input type="date" name="date" defaultValue={today} max={today} required />
      </Field>
      <Field label="Miles">
        <Input name="miles" inputMode="decimal" placeholder="5.0" required />
      </Field>
      <Field label="Time">
        {/* No inputMode: iOS's digit pad ("numeric") has no ":" key, and
            the time is typed as 46:40. */}
        <Input name="time" placeholder="46:40" required />
      </Field>
      <Field label="Type">
        <Select name="kind" defaultValue="easy">
          {RUN_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {RUN_KIND_LABELS[kind]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="col-span-full flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save run"}
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}
