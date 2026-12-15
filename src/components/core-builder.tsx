"use client";

import { useId, useState } from "react";
import { Dialog } from "@/components/dialog";
import { ShuffleIcon, SwapIcon } from "@/components/icons";
import { SupersetBadge, SupersetFrame } from "@/components/superset-frame";
import { Button, ErrorText, IconButton, toggleChipClass } from "@/components/ui";
import { unwrap } from "@/lib/action-result";
import { buildCoreWorkout } from "@/lib/actions/routines";
import {
  buildCircuit,
  circuitSummary,
  CORE_GEAR,
  CORE_INTENSITIES,
  CORE_INTENSITY_LABELS,
  coreRows,
  doseLabel,
  isCoreGear,
  isCoreIntensity,
  swapMove,
  type CoreBuildInput,
  type CoreGear,
  type CoreIntensity,
  type CoreMoveOption,
} from "@/lib/core-builder";
import { CORE_JOB_LABELS } from "@/lib/data/core-menu";
import { errorMessage } from "@/lib/format";
import type { RoutineExercise } from "@/lib/types";

/** What the builder hands back once the build is saved. */
export type CoreBuild = { routineId: string; prescriptions: RoutineExercise[] };

/** The builder's choices, kept on this device between builds. */
const STORAGE_KEY = "core-builder";

type Choices = { intensity: CoreIntensity; gear: CoreGear[] };

const DEFAULT_CHOICES: Choices = { intensity: "medium", gear: CORE_GEAR.map((g) => g.id) };

function readChoices(): Choices {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Choices> | null;
    if (!raw) return DEFAULT_CHOICES;
    return {
      intensity: isCoreIntensity(raw.intensity) ? raw.intensity : DEFAULT_CHOICES.intensity,
      gear: Array.isArray(raw.gear) ? raw.gear.filter(isCoreGear) : DEFAULT_CHOICES.gear,
    };
  } catch {
    return DEFAULT_CHOICES;
  }
}

function saveChoices(choices: Choices) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
  } catch {
    // Private mode or full storage: the choices just aren't remembered.
  }
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * The core finisher builder: pick an intensity and the gear that's free, get
 * a short circuit (core-builder.ts) — shuffle it, swap any move — then save
 * it as the person's build (buildCoreWorkout) and hand it to `onBuilt`: the
 * live session appends it, the launcher starts it. Mounted only while open.
 */
export function CoreBuilder({
  clientId,
  clientName,
  moves,
  lastBuild,
  confirmLabel,
  onBuilt,
  onClose,
}: {
  clientId: string;
  clientName: string;
  /** The menu joined with the catalog (coreMoveOptions). */
  moves: readonly CoreMoveOption[];
  /** The person's last build (variant keys) — a new build steers clear. */
  lastBuild: readonly string[];
  /** "Add to workout", "Use for Nate". */
  confirmLabel: string;
  onBuilt: (build: CoreBuild) => void | Promise<void>;
  onClose: () => void;
}) {
  const headingId = useId();
  const [initial] = useState(() => {
    const choices = readChoices();
    const input: CoreBuildInput = { ...choices, seed: newSeed(), avoid: lastBuild };
    return { choices, picks: buildCircuit(moves, input) };
  });
  const [choices, setChoices] = useState<Choices>(initial.choices);
  const [picks, setPicks] = useState<CoreMoveOption[]>(initial.picks);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = (seed: number, next: Choices = choices): CoreBuildInput => ({ ...next, seed, avoid: lastBuild });

  function choose(next: Choices) {
    setChoices(next);
    saveChoices(next);
    setPicks(buildCircuit(moves, input(newSeed(), next)));
  }

  const toggleGear = (id: CoreGear) =>
    choose({
      ...choices,
      gear: choices.gear.includes(id) ? choices.gear.filter((g) => g !== id) : [...choices.gear, id],
    });

  const rows = coreRows("preview", picks, choices.intensity);

  async function confirm() {
    setSaving(true);
    setError(null);
    try {
      const build = await unwrap(
        buildCoreWorkout(
          clientId,
          choices.intensity,
          picks.map((p) => ({ exerciseId: p.exerciseId, modalityId: p.modalityId })),
        ),
      );
      await onBuilt(build);
      onClose();
    } catch (e) {
      setError(errorMessage(e, "Couldn't save the core build."));
      setSaving(false);
    }
  }

  return (
    <Dialog labelledBy={headingId} placement="sheet" onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-bold">
            Core finisher
          </h2>
          <p className="text-sm text-muted">For {clientName}</p>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">Intensity</legend>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {CORE_INTENSITIES.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={choices.intensity === level}
              onClick={() => choose({ ...choices, intensity: level })}
              className={toggleChipClass(choices.intensity === level, "min-h-11 rounded-md px-3 text-sm")}
            >
              {CORE_INTENSITY_LABELS[level]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">Equipment</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {CORE_GEAR.map((gear) => (
            <button
              key={gear.id}
              type="button"
              aria-pressed={choices.gear.includes(gear.id)}
              onClick={() => toggleGear(gear.id)}
              className={toggleChipClass(choices.gear.includes(gear.id), "min-h-11 rounded-md px-3 text-sm")}
            >
              {gear.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">Floor moves are always in.</p>
      </fieldset>

      <section aria-label="Your circuit" className="mt-5">
        <p className="mb-3 text-sm text-muted">{circuitSummary(rows)}</p>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">No moves fit that gear — switch something on.</p>
        ) : (
          <SupersetFrame letter="A" status={`${rows[0].sets} round${rows[0].sets === 1 ? "" : "s"}`} className="px-1 pt-3 pb-1">
            <ul className="divide-y divide-border">
              {picks.map((pick, i) => (
                <li key={pick.exerciseId} className="flex items-center gap-2 py-1.5 pl-2">
                  <SupersetBadge letter="A" n={i + 1} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{pick.name}</p>
                    <p className="text-xs text-muted">
                      <span className="font-mono text-foreground">{doseLabel(rows[i])}</span> ·{" "}
                      {CORE_JOB_LABELS[pick.job]}
                    </p>
                  </div>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label={`Swap ${pick.name}`}
                    disabled={saving}
                    onClick={() => setPicks(swapMove(moves, picks, i, input(newSeed())))}
                  >
                    <SwapIcon size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
          </SupersetFrame>
        )}
      </section>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button disabled={saving} onClick={() => setPicks(buildCircuit(moves, input(newSeed())))}>
          <ShuffleIcon size={16} /> Shuffle
        </Button>
        <Button variant="primary" disabled={saving || picks.length === 0} onClick={confirm} className="ml-auto">
          {saving ? "Saving…" : confirmLabel}
        </Button>
      </div>
      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>
    </Dialog>
  );
}
