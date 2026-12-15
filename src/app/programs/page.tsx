import type { Metadata } from "next";
import Link from "next/link";
import { CreateNamedForm } from "@/components/create-named-form";
import { MaintenanceForm } from "@/components/maintenance-form";
import { Chip, PageShell, Section } from "@/components/ui";
import { createProgram } from "@/lib/actions/programs";
import { addBuiltInRoutines, createRoutine, updateBuiltInRoutines } from "@/lib/actions/routines";
import { builtInRoutineDrift } from "@/lib/built-in-routines";
import { isBuiltCoreRoutine } from "@/lib/core-builder";
import { loadGymData } from "@/lib/db/snapshot";
import { DAY_LABELS } from "@/lib/periods";
import { plural } from "@/lib/format";

/** One list per section: a single bordered card, one link row per item —
 *  everything on one line at md+, the summary drops below on phones. */
const listClass = "divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface";
const rowClass =
  "flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-2 hover:bg-current/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60 md:flex-nowrap";
const summaryClass = "w-full truncate text-xs text-muted md:w-auto md:min-w-0 md:flex-1";

export const metadata: Metadata = { title: "Plan" };

/**
 * Planning hub: programs (weekly schedules) and the routines they're built
 * from. Each row is one link to its editor with a one-line summary; create
 * controls live in each section header, duplicate/delete in the editors.
 */
export default async function PlanPage() {
  const data = await loadGymData();
  const programs = [...data.programs].sort((a, b) => a.name.localeCompare(b.name));
  // Core builds are each person's scratch finisher, made in the builder.
  const routines = data.routines
    .filter((r) => !isBuiltCoreRoutine(r.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const drift =
    data.source === "database" ? builtInRoutineDrift(data) : { missing: [], changed: [] };

  return (
    <PageShell>
      <h1 className="text-3xl font-bold tracking-tight">Plan</h1>

      <Section
        title="Programs"
        action={
          <CreateNamedForm action={createProgram} label="New program" nameLabel="New program name" />
        }
      >
        <ul className={listClass}>
          {programs.map((program) => {
            const assigned = data.assignments.filter(
              (a) => a.programId === program.id && a.status === "active",
            );
            // Week 1 stands in for the shape of the whole program.
            const schedule = data.programDays
              .filter((d) => d.programId === program.id && d.week === 1)
              .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
              .map(
                (d) =>
                  `${DAY_LABELS[d.dayOfWeek - 1]} ${data.routineById.get(d.routineId)?.name ?? d.routineId}`,
              )
              .join(" · ");
            return (
              <li key={program.id}>
                <Link href={`/programs/${program.id}`} className={rowClass}>
                  <span className="shrink-0 font-semibold">{program.name}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {plural(program.weeks, "week")}
                  </span>
                  {assigned.map((a) => (
                    <Chip key={a.id}>
                      {data.clientById.get(a.clientId)?.firstName ?? a.clientId}
                    </Chip>
                  ))}
                  <span className={summaryClass}>{schedule || "Nothing scheduled yet"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        title="Routines"
        action={
          <CreateNamedForm action={createRoutine} label="New routine" nameLabel="New routine name" />
        }
      >
        {(drift.missing.length > 0 || drift.changed.length > 0) && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5">
            <p className="min-w-56 flex-1 text-sm text-muted">
              Built-in <span className="font-semibold text-foreground">finishers</span> — short
              Care routines (low back, knee, shoulder, hips, posture, ankle), 3 exercises and
              under 10 minutes each. Core finishers come from the builder at the end of a
              workout or on Today.
              {drift.changed.length > 0 && (
                <>
                  {" "}
                  {plural(drift.changed.length, "built-in")} differ from the current version:{" "}
                  {drift.changed.map((r) => r.name).join(", ")}.
                </>
              )}
            </p>
            {drift.missing.length > 0 && (
              <MaintenanceForm
                action={addBuiltInRoutines}
                label={`Add ${plural(drift.missing.length, "finisher")}`}
                pendingLabel="Adding…"
              />
            )}
            {drift.changed.length > 0 && (
              <MaintenanceForm
                action={updateBuiltInRoutines}
                label={`Update ${plural(drift.changed.length, "finisher")}`}
                pendingLabel="Updating…"
                confirmText={`Replace ${plural(drift.changed.length, "built-in finisher")} with the current version? Edits you made to them will be lost.`}
              />
            )}
          </div>
        )}
        <ul className={listClass}>
          {routines.map((routine) => {
            const prescriptions = data.exercisesByRoutine.get(routine.id) ?? [];
            const names = prescriptions
              .map((rx) => data.exerciseById.get(rx.exerciseId)?.name ?? rx.exerciseId)
              .join(", ");
            return (
              <li key={routine.id}>
                <Link href={`/routines/${routine.id}`} className={rowClass}>
                  <span className="shrink-0 font-semibold">{routine.name}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {plural(prescriptions.length, "exercise")}
                  </span>
                  <span className={summaryClass}>{names || "No exercises yet"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>
    </PageShell>
  );
}
