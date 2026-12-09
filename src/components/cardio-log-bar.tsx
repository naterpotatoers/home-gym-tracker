"use client";

import { useState } from "react";
import { PlusIcon } from "@/components/icons";
import { LogRunForm } from "@/components/running-section";
import { Button } from "@/components/ui";
import { LogWalkForm } from "@/components/walking-section";

type Kind = "walk" | "run";
const KINDS: readonly { kind: Kind; label: string }[] = [
  { kind: "walk", label: "Log walk" },
  { kind: "run", label: "Log run" },
];

/**
 * The Cardio tab's entry point for cardio done outside a workout: "Log walk"
 * and "Log run", with the one open form beneath. Echo Bike pieces aren't
 * here — they are logged inside a session.
 */
export function CardioLogBar({
  clientId,
  today,
  lastWalkMiles,
}: {
  clientId: string;
  today: string;
  /** Pre-fill for the walk form's miles: the last walk's distance. */
  lastWalkMiles: number | null;
}) {
  const [open, setOpen] = useState<Kind | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2">
        {KINDS.map(({ kind, label }) => (
          <Button
            key={kind}
            variant="secondary"
            onClick={() => setOpen((current) => (current === kind ? null : kind))}
            aria-expanded={open === kind}
          >
            <PlusIcon size={16} /> {label}
          </Button>
        ))}
      </div>
      {open !== null && (
        <div className="mt-3">
          {open === "walk" ? (
            <LogWalkForm clientId={clientId} today={today} lastMiles={lastWalkMiles} onDone={close} />
          ) : (
            <LogRunForm clientId={clientId} today={today} onDone={close} />
          )}
        </div>
      )}
    </div>
  );
}
