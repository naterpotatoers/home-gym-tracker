"use client";

import { useMemo } from "react";
import { BodyHeatmap } from "@/components/body-heatmap";
import { Dialog } from "@/components/dialog";
import { MuscleCoverageBars } from "@/components/muscle-coverage";
import { Button } from "@/components/ui";
import { coverageByGroup, prescribedCoverage } from "@/lib/coverage";
import type { ExerciseCatalog } from "@/lib/exercise-catalog";
import { coverageHeat, coverageMax } from "@/lib/heat";
import type { RoutineExercise } from "@/lib/types";

/** The routine editor's coverage side sheet — the body map and per-muscle
 *  bars for the rows as they stand, without scrolling away from the editor. */
export function RoutineCoverageSheet({
  catalog,
  rows,
  onClose,
}: {
  catalog: ExerciseCatalog;
  rows: readonly RoutineExercise[];
  onClose: () => void;
}) {
  const coverage = useMemo(() => prescribedCoverage(catalog, rows), [catalog, rows]);
  const heat = useMemo(() => {
    const max = coverageMax(coverage);
    return { max, values: coverageHeat(coverage, max) };
  }, [coverage]);

  return (
    <Dialog labelledBy="coverage-sheet-title" placement="side" onClose={onClose}>
      <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
        <h2 id="coverage-sheet-title" className="text-lg font-semibold">
          Muscle coverage
        </h2>
        <Button variant="ghost" autoFocus onClick={onClose}>
          Close
        </Button>
      </div>
      {/* One routine is one session — "neglected" only means something
          across a program's week, so that callout lives on the program page. */}
      <p className="mb-3 text-xs text-muted">Working sets per session of this routine.</p>
      <BodyHeatmap
        values={[...heat.values]}
        catalog={catalog}
        title="Body map"
        maxLabel={`${heat.max.toFixed(1)} sets/session`}
      />
      <div className="mt-6">
        <MuscleCoverageBars groups={coverageByGroup(coverage)} />
      </div>
    </Dialog>
  );
}
