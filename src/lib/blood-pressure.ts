import { plural } from "./format";
import type { GymData } from "./gym-data";
import { addDaysIso, shortDayLabel, timeLabel } from "./periods";
import type { BpReading, ClientId } from "./types";

/**
 * Blood pressure — pure queries over the snapshot, for the Log tab. The app
 * records and labels readings; it never advises. Categories are the American
 * Heart Association's chart for adults (plus "low", the usual under-90/60
 * convention, so 85/55 is not called normal); a reading always shows its
 * category as a word, with colour only reinforcing it.
 */

export type BpCategory = "very_high" | "stage2" | "stage1" | "elevated" | "low" | "normal";

export const BP_CATEGORY_LABELS: Record<BpCategory, string> = {
  very_high: "very high",
  stage2: "stage 2 range",
  stage1: "stage 1 range",
  elevated: "elevated",
  low: "low",
  normal: "normal",
};

/**
 * The legend, in the order a reading is checked: read down, and the first
 * line that fits is the word shown (the screen says so). Each rule is its
 * words and, beside them, the same thing as a test — `bpCategory` below is
 * the code's own answer, and blood-pressure.test.ts holds the two together
 * for every reading, so the legend can't describe a different chart.
 */
export const BP_CATEGORY_RULES: readonly {
  category: BpCategory;
  rule: string;
  fits: (systolic: number, diastolic: number) => boolean;
}[] = [
  { category: "very_high", rule: "top over 180, or bottom over 120", fits: (s, d) => s > 180 || d > 120 },
  { category: "stage2", rule: "top 140 or more, or bottom 90 or more", fits: (s, d) => s >= 140 || d >= 90 },
  {
    category: "stage1",
    rule: "top 130–139, or bottom 80–89",
    fits: (s, d) => (s >= 130 && s <= 139) || (d >= 80 && d <= 89),
  },
  {
    category: "elevated",
    rule: "top 120–129 with bottom under 80",
    fits: (s, d) => s >= 120 && s <= 129 && d < 80,
  },
  { category: "low", rule: "top under 90, or bottom under 60", fits: (s, d) => s < 90 || d < 60 },
  {
    category: "normal",
    rule: "top 90–119 with bottom 60–79",
    fits: (s, d) => s >= 90 && s <= 119 && d >= 60 && d <= 79,
  },
];

/** A reading's category. The two numbers can disagree (128/92): the higher
 *  category wins, which is how the chart is read. */
export function bpCategory(systolic: number, diastolic: number): BpCategory {
  if (systolic > 180 || diastolic > 120) return "very_high";
  if (systolic >= 140 || diastolic >= 90) return "stage2";
  if (systolic >= 130 || diastolic >= 80) return "stage1";
  if (systolic >= 120) return "elevated";
  if (systolic < 90 || diastolic < 60) return "low";
  return "normal";
}

/** One person's readings, newest first: by day, then by time within the day
 *  (a reading with no time sorts after the timed ones), then by id. */
export function bpReadingsFor(data: GymData, clientId: ClientId): BpReading[] {
  return data.bpReadings
    .filter((r) => r.clientId === clientId)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.time ?? "").localeCompare(a.time ?? "") ||
        b.id.localeCompare(a.id),
    );
}

/** "118/76" */
export function bpLabel(r: Pick<BpReading, "systolic" | "diastolic">): string {
  return `${r.systolic}/${r.diastolic}`;
}

/** The mean reading, each number rounded — null with nothing to average. */
export function bpAverage(
  readings: readonly Pick<BpReading, "systolic" | "diastolic">[],
): { systolic: number; diastolic: number } | null {
  if (readings.length === 0) return null;
  const mean = (pick: (r: Pick<BpReading, "systolic" | "diastolic">) => number) =>
    Math.round(readings.reduce((sum, r) => sum + pick(r), 0) / readings.length);
  return { systolic: mean((r) => r.systolic), diastolic: mean((r) => r.diastolic) };
}

/** "30-day average: 124/79 (3 readings)" over the `days` days ending today —
 *  null with fewer than two readings in it (one reading is not an average). */
export function bpRecentAverageLabel(
  data: GymData,
  clientId: ClientId,
  todayIso: string,
  days = 30,
): string | null {
  const since = addDaysIso(todayIso, -(days - 1));
  const recent = bpReadingsFor(data, clientId).filter((r) => r.date >= since && r.date <= todayIso);
  const average = bpAverage(recent);
  if (!average || recent.length < 2) return null;
  return `${days}-day average: ${bpLabel(average)} (${plural(recent.length, "reading")})`;
}

/** One reading as display text — plain data for the history list. */
export type BpView = {
  id: string;
  date: string;
  dayLabel: string;
  /** "7:30 AM", or null when the time wasn't noted. */
  time: string | null;
  reading: string;
  pulse: number | null;
  category: BpCategory;
  categoryLabel: string;
  notes: string;
};

/** The newest `limit` readings, newest first. */
export function bpHistory(data: GymData, clientId: ClientId, todayIso: string, limit = 12): BpView[] {
  return bpReadingsFor(data, clientId)
    .slice(0, limit)
    .map((r) => {
      const category = bpCategory(r.systolic, r.diastolic);
      return {
        id: r.id,
        date: r.date,
        dayLabel: shortDayLabel(r.date, todayIso),
        time: r.time === null ? null : timeLabel(r.time),
        reading: bpLabel(r),
        pulse: r.pulse,
        category,
        categoryLabel: BP_CATEGORY_LABELS[category],
        notes: r.notes,
      };
    });
}
