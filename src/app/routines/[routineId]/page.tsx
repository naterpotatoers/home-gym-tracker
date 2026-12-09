import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoutineEditor } from "@/components/routine-editor";
import { PageShell } from "@/components/ui";
import { loadGymData } from "@/lib/db/snapshot";
import { catalogSlice } from "@/lib/exercise-catalog";
import { snapshotTitle } from "@/lib/page-title";
import { availableVariants, recentVariantKeys } from "@/lib/queries";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ routineId: string }>;
}): Promise<Metadata> {
  const { routineId } = await params;
  return snapshotTitle((data) => data.routineById.get(routineId)?.name);
}

export default async function RoutinePage({
  params,
}: {
  params: Promise<{ routineId: string }>;
}) {
  const { routineId } = await params;
  const data = await loadGymData();
  const routine = data.routineById.get(routineId);
  if (!routine) notFound();

  return (
    <PageShell>
      <RoutineEditor
        routine={routine}
        initialRows={data.exercisesByRoutine.get(routineId) ?? []}
        variants={availableVariants(data)}
        catalog={catalogSlice(data)}
        recentKeys={recentVariantKeys(data)}
      />
    </PageShell>
  );
}
