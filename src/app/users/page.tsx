import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { PlusIcon } from "@/components/icons";
import { buttonClass, Card, Note, PageShell } from "@/components/ui";
import { logBpReading } from "@/lib/actions/blood-pressure";
import { createClient, deleteClient, updateClient } from "@/lib/actions/clients";
import { createWeighIn, deleteWeighIn } from "@/lib/actions/weigh-ins";
import { bpLabel, bpReadingsFor } from "@/lib/blood-pressure";
import { loadGymData } from "@/lib/db/snapshot";
import { recentFoods } from "@/lib/nutrition";
import { localTimeHm, localTodayIso, shortDayLabel, timeLabel } from "@/lib/periods";
import { parseProgressParams, progressHref } from "@/lib/progress-url";
import { clientSummaries, resumeTargetForClient } from "@/lib/queries";
import { garminAthlete } from "@/lib/garmin";
import { stravaAthlete } from "@/lib/strava";
import type { RunSource } from "@/lib/types";

/** Which import sources sync this person's runs — each source has one
 *  configured athlete (server env). */
function runSyncSourcesFor(clientId: string): RunSource[] {
  return [
    ...(stravaAthlete() === clientId ? (["strava"] as const) : []),
    ...(garminAthlete() === clientId ? (["garmin"] as const) : []),
  ];
}
import { weighInHistory } from "@/lib/weigh-ins";
import { BpHistory } from "./_components/bp-history";
import { ProfileForm } from "./_components/forms";
import { LogPane } from "./_components/log-pane";
import { CardioPane } from "./_components/cardio-pane";
import { Overview } from "./_components/overview";
import { PersonHeader } from "./_components/person-header";
import { PersonSwitcher } from "./_components/person-switcher";
import { ViewTabs } from "./_components/view-tabs";

export const metadata: Metadata = { title: "Clients" };

/**
 * The Clients hub: everyone who trains here, one selected at a time. A person
 * header strip (counts + Start/Resume) sits above four panes — Progress
 * (lifts, recent workouts, muscle work), Cardio (runs, walks, bike), Log
 * (body weight, blood pressure and food for one picked day), Profile
 * (slow-changing fields) — plus an add-person pane.
 * The page title is the person picker (a dropdown, so the roster never eats
 * a sidebar's width on an iPad). Selection and view live in the URL via
 * progressHref, so every state is linkable.
 */
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const raw = await searchParams;
  const data = await loadGymData();
  const params = parseProgressParams(raw, data);
  const today = localTodayIso();
  const summaries = clientSummaries(data, today);

  const migrationNote = data.clientsSource === "seed" && (
    <p className="mb-6 rounded-md border border-warning px-3 py-2 text-xs">
      The clients table doesn&apos;t exist yet — run{" "}
      <code className="font-mono">supabase/schema.sql</code> in the Supabase
      SQL editor. Until then this page is read-only.
    </p>
  );

  const addPersonCard = (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">Add a client</h2>
      <ProfileForm action={createClient} submitLabel="Add client" />
    </Card>
  );

  const person = data.clientById.get(params.client);
  if (!person) {
    // Empty roster: this page IS where people get added, so go straight there.
    return (
      <PageShell>
        {migrationNote}
        <h1 className="mb-4 text-3xl font-bold tracking-tight">Clients</h1>
        {addPersonCard}
      </PageShell>
    );
  }

  const summary = summaries.find((s) => s.client.id === person.id);
  const history = weighInHistory(data, person.id);
  const resume = resumeTargetForClient(data, person.id);

  // Picking a person keeps the current view — except from the add pane,
  // which is person-independent, so it lands on their Progress tab.
  const adding = params.view === "add";
  const personOptions = summaries.map(({ client }) => ({
    id: client.id,
    label: client.isTrainer ? `${client.firstName} · trainer` : client.firstName,
    href: progressHref({ ...params, client: client.id, view: adding ? "metrics" : params.view }),
  }));

  return (
    <PageShell>
      {migrationNote}
      <h1 className="sr-only">Clients</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PersonSwitcher
          options={personOptions}
          selectedId={adding ? "" : person.id}
          color={person.color}
        />
        <Link
          href={progressHref({ ...params, view: adding ? "metrics" : "add" })}
          className={buttonClass(adding ? "secondary" : "primary")}
        >
          {adding ? (
            "Cancel"
          ) : (
            <>
              <PlusIcon size={16} /> Add client
            </>
          )}
        </Link>
      </div>

      <div className="mt-6 min-w-0">
        {params.view === "add" ? (
          addPersonCard
        ) : (
          <>
            {summary && <PersonHeader summary={summary} resumeHref={resume?.href ?? null} />}
            <ViewTabs params={params} />

            {params.view === "profile" ? (
              <Card className="mt-4">
                <ProfileForm
                  key={person.id}
                  action={updateClient.bind(null, person.id)}
                  client={person}
                  submitLabel={`Save ${person.firstName}`}
                  extra={
                    <ConfirmDeleteButton
                      action={deleteClient.bind(null, person.id)}
                      confirmText={`Delete ${person.firstName}? Only possible while they have no sessions, assignments, or body weight entries.`}
                      ariaLabel={`Delete ${person.firstName}`}
                      className="ml-auto text-danger-text"
                    />
                  }
                />
              </Card>
            ) : params.view === "cardio" ? (
              <CardioPane
                data={data}
                client={person.id}
                today={today}
                runSyncSources={runSyncSourcesFor(person.id)}
              />
            ) : params.view === "tracking" ? (
              <LogPane
                key={person.id}
                clientId={person.id}
                today={today}
                weighInAction={createWeighIn.bind(null, person.id)}
                bpAction={logBpReading.bind(null, person.id)}
                bp={
                  data.bpSource === "missing"
                    ? null
                    : bpReadingsFor(data, person.id).map((r) => ({
                        date: r.date,
                        label: r.time ? `${bpLabel(r)} at ${timeLabel(r.time)}` : bpLabel(r),
                      }))
                }
                nowTime={localTimeHm()}
                weighIns={history.map((w) => ({
                  date: w.date,
                  bodyweightLbs: w.bodyweightLbs,
                }))}
                nutrition={
                  data.nutritionSource === "missing"
                    ? null
                    : {
                        foods: [...data.foods],
                        recents: recentFoods(data, person.id),
                        logs: data.foodLogs.filter((l) => l.clientId === person.id),
                      }
                }
              >
                <BpHistory data={data} client={person.id} today={today} />
                {history.length > 0 && (
                  <Card>
                    <h2 className="mb-2 text-sm font-semibold">Body weight history</h2>
                    <ul className="divide-y divide-border border-t border-border text-sm">
                      {history
                        .slice(-12)
                        .reverse()
                        .map((w) => (
                          <li key={w.id} className="flex items-center gap-3 py-1">
                            <span className="w-24 shrink-0 text-xs text-muted">{shortDayLabel(w.date, today)}</span>
                            <span className="font-mono">{w.bodyweightLbs} lb</span>
                            <ConfirmDeleteButton
                              action={deleteWeighIn.bind(null, w.id)}
                              confirmText={`Delete the ${shortDayLabel(w.date, today)} (${w.bodyweightLbs} lb) body weight entry?`}
                              ariaLabel={`Delete body weight entry: ${shortDayLabel(w.date, today)} (${w.bodyweightLbs} lb)`}
                              title="Delete body weight entry"
                            />
                          </li>
                        ))}
                    </ul>
                    <Note>
                      Bodyweight drives bodyweight-exercise e1RMs and
                      assisted / weighted pull-up loads — keep it fresh-ish.
                    </Note>
                  </Card>
                )}
              </LogPane>
            ) : (
              <Overview
                data={data}
                client={person.id}
                params={params}
                personName={person.firstName}
                today={today}
              />
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
