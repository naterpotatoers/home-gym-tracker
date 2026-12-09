import { describe, expect, it } from "vitest";
import {
  BP_CATEGORY_LABELS,
  BP_CATEGORY_RULES,
  bpAverage,
  bpCategory,
  bpHistory,
  bpReadingsFor,
  bpRecentAverageLabel,
} from "./blood-pressure";
import { seedSnapshot } from "./data/seed-snapshot";
import { buildGymData } from "./gym-data";
import type { BpReading } from "./types";

const reading = (o: Partial<BpReading>): BpReading => ({
  id: "bp_x",
  clientId: "nate",
  date: "2026-12-08",
  time: null,
  systolic: 118,
  diastolic: 76,
  pulse: null,
  notes: "",
  ...o,
});

describe("bpCategory", () => {
  it("follows the chart at every boundary", () => {
    const cases: [number, number, string][] = [
      [119, 79, "normal"],
      [90, 60, "normal"],
      [120, 79, "elevated"],
      [129, 79, "elevated"],
      [130, 79, "stage1"],
      [119, 80, "stage1"],
      [139, 89, "stage1"],
      [140, 80, "stage2"],
      [120, 90, "stage2"],
      [180, 120, "stage2"],
      [181, 80, "very_high"],
      [150, 121, "very_high"],
      [89, 59, "low"],
      [89, 70, "low"],
      [100, 59, "low"],
    ];
    for (const [systolic, diastolic, category] of cases) {
      expect(bpCategory(systolic, diastolic), `${systolic}/${diastolic}`).toBe(category);
    }
  });

  it("the higher category wins when the two numbers disagree", () => {
    expect(bpCategory(128, 92)).toBe("stage2");
    expect(bpCategory(145, 70)).toBe("stage2");
    expect(bpCategory(118, 84)).toBe("stage1");
  });

  it("every category has a label and a legend rule", () => {
    const categories = Object.keys(BP_CATEGORY_LABELS).sort();
    expect(BP_CATEGORY_RULES.map((r) => r.category).sort()).toEqual(categories);
  });

  // The legend is read top-down ("the first line that fits"). For every
  // reading a cuff could show, that reading of the legend must give the
  // word the code gives — it used to list normal above low and call 85/55
  // "normal" where the code says "low".
  it("the legend, read from the top, says what the code says — for every reading", () => {
    for (let systolic = 50; systolic <= 230; systolic++) {
      for (let diastolic = 30; diastolic <= 140; diastolic++) {
        const first = BP_CATEGORY_RULES.find((r) => r.fits(systolic, diastolic));
        expect(first?.category, `${systolic}/${diastolic}`).toBe(bpCategory(systolic, diastolic));
      }
    }
  });

  it("the legend runs highest first, with normal last", () => {
    expect(BP_CATEGORY_RULES.map((r) => r.category)).toEqual([
      "very_high",
      "stage2",
      "stage1",
      "elevated",
      "low",
      "normal",
    ]);
  });

  it("the normal line fits only normal readings", () => {
    const normal = BP_CATEGORY_RULES.find((r) => r.category === "normal")!;
    expect(normal.fits(85, 55)).toBe(false); // low
    expect(normal.fits(118, 76)).toBe(true);
    expect(normal.rule).toBe("top 90–119 with bottom 60–79");
  });
});

const data = buildGymData({
  ...seedSnapshot(),
  bpSource: "database",
  bpReadings: [
    reading({ id: "a", date: "2026-12-08", time: "07:30", systolic: 118, diastolic: 76, pulse: 62 }),
    reading({ id: "b", date: "2026-12-08", time: "21:10", systolic: 131, diastolic: 82 }),
    reading({ id: "c", date: "2026-12-08", time: null, systolic: 124, diastolic: 78 }),
    reading({ id: "d", date: "2026-12-01", time: "07:45", systolic: 124, diastolic: 79, notes: "left arm" }),
    reading({ id: "e", date: "2026-10-01", systolic: 160, diastolic: 100 }),
    reading({ id: "f", date: "2026-12-05", clientId: "lidia" }),
  ],
});

describe("bpReadingsFor", () => {
  it("newest first: by day, then time, untimed readings last within a day", () => {
    expect(bpReadingsFor(data, "nate").map((r) => r.id)).toEqual(["b", "a", "c", "d", "e"]);
    expect(bpReadingsFor(data, "gabriel")).toEqual([]);
  });
});

describe("averages", () => {
  it("rounds the mean of each number", () => {
    expect(bpAverage([reading({ systolic: 118, diastolic: 76 }), reading({ systolic: 131, diastolic: 81 })])).toEqual({
      systolic: 125,
      diastolic: 79,
    });
    expect(bpAverage([])).toBeNull();
  });

  it("labels the last 30 days, and needs two readings to call it an average", () => {
    // a, b, c, d — the October reading is outside the window.
    expect(bpRecentAverageLabel(data, "nate", "2026-12-08")).toBe("30-day average: 124/79 (4 readings)");
    expect(bpRecentAverageLabel(data, "lidia", "2026-12-08")).toBeNull();
    expect(bpRecentAverageLabel(data, "gabriel", "2026-12-08")).toBeNull();
  });
});

describe("bpHistory", () => {
  it("gives each reading its numbers, time and category word", () => {
    const rows = bpHistory(data, "nate", "2026-12-08", 3);
    expect(rows.map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(rows[0]).toMatchObject({ reading: "131/82", time: "9:10 PM", category: "stage1", categoryLabel: "stage 1 range" });
    expect(rows[1]).toMatchObject({ reading: "118/76", time: "7:30 AM", pulse: 62, categoryLabel: "normal" });
    expect(rows[2].time).toBeNull();
  });
});
