import { CardioLogBar } from "@/components/cardio-log-bar";
import { ConditioningSection } from "@/components/conditioning-section";
import { RunningSection } from "@/components/running-section";
import { WalkingSection } from "@/components/walking-section";
import { conditioningSummaries, warmupSummary } from "@/lib/conditioning-history";
import type { GymData } from "@/lib/gym-data";
import { runLog, runnerSummary } from "@/lib/running";
import type { ClientId, RunSource } from "@/lib/types";
import { lastWalkMiles, walkerSummary, walkLog } from "@/lib/walking";
import { BIKE_WARMUP_RX } from "@/lib/warmup";

/**
 * Clients › Cardio: a log bar (walk / run), then whatever this person does —
 * Running (synced from Strava/Garmin or logged by hand, twelve weeks of
 * mileage), Walking (twelve weeks of minutes), Echo Bike pieces (finishers,
 * then warm-ups as their own series). A section shows only once it has
 * something in it, so a walker's tab is about walking. Kept apart from Lifts
 * — cardio never enters a strength number, and a walk never counts as a run.
 */
export function CardioPane({
  data,
  client,
  today,
  runSyncSources,
}: {
  data: GymData;
  client: ClientId;
  today: string;
  /** Import sources syncing this person's runs (strava.ts/garmin.ts are
   *  server-only, so the page decides). */
  runSyncSources: RunSource[];
}) {
  const runs = runLog(data, client, today);
  const walks = walkLog(data, client, today);
  const warmups = warmupSummary(data, client, BIKE_WARMUP_RX.exerciseId);
  const bike = [...conditioningSummaries(data, client), ...(warmups ? [warmups] : [])];
  // Someone whose runs sync keeps the section (and its Sync button) before
  // the first import.
  const showRunning =
    data.runsSource !== "missing" && (runs.length > 0 || runSyncSources.some((s) => s !== "manual"));
  const nothingYet = !showRunning && walks.length === 0 && bike.length === 0;
  return (
    <>
      <CardioLogBar clientId={client} today={today} lastWalkMiles={lastWalkMiles(data, client)} />
      {data.walksSource === "missing" && (
        <MigrationNote what="Walks aren't" file="2026-12-08-walks.sql" />
      )}
      {data.runsSource === "missing" && <MigrationNote what="Running isn't" file="2026-11-07-runs.sql" />}
      {nothingYet && (
        <p className="mt-8 text-sm text-muted">
          No cardio logged yet. Log a walk or a run above; Echo Bike pieces from workouts show up here on
          their own.
        </p>
      )}
      {showRunning && (
        <RunningSection runner={runnerSummary(data, client, today, runSyncSources)} log={runs} />
      )}
      {walks.length > 0 && <WalkingSection summary={walkerSummary(data, client, today)} log={walks} />}
      {bike.length > 0 && <ConditioningSection summaries={bike} today={today} />}
    </>
  );
}

function MigrationNote({ what, file }: { what: string; file: string }) {
  return (
    <p className="mt-4 rounded-md border border-warning px-3 py-2 text-xs">
      {what} set up yet — run <code className="font-mono">supabase/migrations/{file}</code> in the Supabase
      SQL editor, then reload.
    </p>
  );
}
