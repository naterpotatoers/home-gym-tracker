import { groupBy } from "./exercise-catalog";
import { plural } from "./format";
import type { GymData } from "./gym-data";
import {
  addDaysIso,
  inMondayWeek,
  minutesLabel,
  mondayOf,
  shortDayLabel,
  weekdayDateLabel,
  weekOfLabel,
} from "./periods";
import { milesLabel } from "./running";
import type { ClientId, SessionCondition, Walk } from "./types";

/**
 * Walks — pure queries over the snapshot, for the Cardio tab. A walk is time
 * first: the distance is often not known, so every tally is in minutes and
 * miles appear only for the walks that have them. Walks never enter running
 * mileage (they are their own table) or any strength number.
 */

/** One person's walks, newest first. */
export function walksFor(data: GymData, clientId: ClientId): Walk[] {
  return data.walks
    .filter((w) => w.clientId === clientId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export type WalkTally = {
  walks: number;
  seconds: number;
  /** Miles over the walks that recorded a distance… */
  miles: number;
  /** …and how many of them that is. */
  withDistance: number;
};

export function walkTally(walks: readonly Walk[]): WalkTally {
  const measured = walks.filter((w) => w.distanceMiles !== null);
  return {
    walks: walks.length,
    seconds: walks.reduce((sum, w) => sum + w.durationSeconds, 0),
    miles: measured.reduce((sum, w) => sum + (w.distanceMiles ?? 0), 0),
    withDistance: measured.length,
  };
}

/** "3 walks · 2 h 15 min · 6.6 mi" — and when only some walks have a
 *  distance, "… · 4.4 mi over 2 of 3 walks", so a partial total never reads
 *  as the whole week's. No miles at all when none were recorded. */
export function walkTallyLabel(tally: WalkTally): string {
  const parts = [plural(tally.walks, "walk"), minutesLabel(tally.seconds)];
  if (tally.withDistance > 0) {
    const miles = milesLabel(tally.miles);
    parts.push(
      tally.withDistance === tally.walks
        ? miles
        : `${miles} over ${tally.withDistance} of ${plural(tally.walks, "walk")}`,
    );
  }
  return parts.join(" · ");
}

/** One walk as display text — plain data for the client-side section. */
export type WalkView = {
  id: string;
  dayLabel: string;
  minutes: string;
  /** Null when the distance wasn't recorded. */
  miles: string | null;
  felt: SessionCondition | null;
  notes: string;
};

function walkView(w: Walk, dayLabel: string): WalkView {
  return {
    id: w.id,
    dayLabel,
    minutes: minutesLabel(w.durationSeconds),
    miles: w.distanceMiles === null ? null : milesLabel(w.distanceMiles),
    felt: w.felt,
    notes: w.notes,
  };
}

export type WalkerSummary = {
  /** This Monday-week, e.g. "3 walks · 2 h 15 min"; null with none yet. */
  week: string | null;
  /** The last `weeks` Monday-weeks, oldest first: { "Oct 6", 95 } minutes. */
  weekly: { label: string; minutes: number }[];
};

/** The Walking section's header: this week's tally and the weekly minutes
 *  chart (`weeks` long). */
export function walkerSummary(
  data: GymData,
  clientId: ClientId,
  todayIso: string,
  weeks = 12,
): WalkerSummary {
  const mine = walksFor(data, clientId);
  const current = mondayOf(todayIso);
  const thisWeek = mine.filter((w) => inMondayWeek(w.date, current));
  return {
    week: thisWeek.length > 0 ? walkTallyLabel(walkTally(thisWeek)) : null,
    weekly: Array.from({ length: weeks }, (_, i) => {
      const weekStart = addDaysIso(current, -7 * (weeks - 1 - i));
      const seconds = walkTally(mine.filter((w) => inMondayWeek(w.date, weekStart))).seconds;
      return { label: shortDayLabel(weekStart), minutes: Math.round(seconds / 60) };
    }),
  };
}

/** The distance the "Log walk" form starts with: the person's most recent
 *  walk's, exactly as entered — blank (null) when that walk had none or they
 *  have never logged one. Pre-fill is the last value, never a suggestion. */
export function lastWalkMiles(data: GymData, clientId: ClientId): number | null {
  return walksFor(data, clientId)[0]?.distanceMiles ?? null;
}

export type WalkLogWeek = {
  weekStart: string;
  /** "Week of Nov 16". */
  label: string;
  tally: string;
  walks: WalkView[];
};

/** Every walk, grouped into Monday-weeks, newest week (and walk) first.
 *  Weeks without walks are left out. */
export function walkLog(data: GymData, clientId: ClientId, todayIso: string): WalkLogWeek[] {
  return [...groupBy(walksFor(data, clientId), (walk) => mondayOf(walk.date))]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStart, walks]) => ({
      weekStart,
      label: weekOfLabel(weekStart, todayIso),
      tally: walkTallyLabel(walkTally(walks)),
      walks: walks.map((w) => walkView(w, weekdayDateLabel(w.date, todayIso))),
    }));
}
