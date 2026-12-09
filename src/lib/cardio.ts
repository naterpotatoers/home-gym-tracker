import { conditioningPieceDates } from "./conditioning-history";
import { plural } from "./format";
import type { GymData } from "./gym-data";
import { inMondayWeek, minutesLabel, mondayOf } from "./periods";
import { milesLabel, runsFor } from "./running";
import type { ClientId } from "./types";
import { walksFor, walkTally } from "./walking";

/**
 * The Progress tab's one cardio line, across everything the Cardio tab
 * shows: this Monday-week's runs, walks and bike pieces —
 * "2 runs, 8.3 mi · 3 walks, 2 h 15 min · 1 bike piece". Each activity keeps
 * its own measure (runs in miles, walks in minutes); nothing is summed across
 * them. "nothing yet" for someone who does cardio but hasn't this week, null
 * for someone who never has.
 */
export function cardioWeekLine(data: GymData, clientId: ClientId, todayIso: string): string | null {
  const runs = runsFor(data, clientId);
  const walks = walksFor(data, clientId);
  const bikeDates = conditioningPieceDates(data, clientId);
  if (runs.length === 0 && walks.length === 0 && bikeDates.length === 0) return null;

  const weekStart = mondayOf(todayIso);
  const weekRuns = runs.filter((r) => inMondayWeek(r.date, weekStart));
  const weekWalks = walks.filter((w) => inMondayWeek(w.date, weekStart));
  const weekBike = bikeDates.filter((date) => inMondayWeek(date, weekStart)).length;
  const runMiles = weekRuns.reduce((sum, r) => sum + r.distanceMiles, 0);

  const parts = [
    weekRuns.length > 0 ? `${plural(weekRuns.length, "run")}, ${milesLabel(runMiles)}` : null,
    weekWalks.length > 0
      ? `${plural(weekWalks.length, "walk")}, ${minutesLabel(walkTally(weekWalks).seconds)}`
      : null,
    weekBike > 0 ? plural(weekBike, "bike piece") : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" · ") : "nothing yet";
}
