import { describe, expect, it } from "vitest";
import { cardioWeekLine } from "./cardio";
import { seedSnapshot } from "./data/seed-snapshot";
import { buildGymData } from "./gym-data";
import { runWeek } from "./running";
import type { Run, Walk } from "./types";

const run = (o: Partial<Run>): Run => ({
  id: "run_x",
  clientId: "nate",
  date: "2026-11-07",
  distanceMiles: 7,
  durationSeconds: 7 * 560,
  kind: "easy",
  avgHeartRate: null,
  elevationGainFt: null,
  name: "",
  source: "manual",
  externalId: null,
  notes: "",
  ...o,
});

const walk = (o: Partial<Walk>): Walk => ({
  id: "walk_x",
  clientId: "nate",
  date: "2026-11-07",
  durationSeconds: 45 * 60,
  distanceMiles: null,
  felt: null,
  notes: "",
  ...o,
});

// Week of Mon 2026-11-02. The bike part of the line is covered beside the
// conditioning fixtures (conditioning.test.ts).
const data = buildGymData({
  ...seedSnapshot(),
  runsSource: "database",
  runs: [
    run({ id: "a", date: "2026-11-03", distanceMiles: 5 }),
    run({ id: "b", date: "2026-11-05", distanceMiles: 4.5 }),
    run({ id: "c", date: "2026-11-07", distanceMiles: 7 }),
    run({ id: "e", date: "2026-10-31", distanceMiles: 6 }),
  ],
  walksSource: "database",
  walks: [
    walk({ id: "w1", date: "2026-11-02", distanceMiles: 2.2 }),
    walk({ id: "w2", date: "2026-11-04", durationSeconds: 50 * 60 }),
    walk({ id: "w3", date: "2026-11-03", clientId: "lidia" }),
    walk({ id: "w4", date: "2026-10-28" }),
  ],
});

describe("cardioWeekLine", () => {
  it("lists this week's runs and walks, each in its own measure", () => {
    expect(cardioWeekLine(data, "nate", "2026-11-08")).toBe("3 runs, 16.5 mi · 2 walks, 1 h 35 min");
  });

  it("a walker with no runs gets a walks-only line", () => {
    expect(cardioWeekLine(data, "lidia", "2026-11-08")).toBe("1 walk, 45 min");
  });

  it("says 'nothing yet' on a quiet week and null for someone with no cardio", () => {
    expect(cardioWeekLine(data, "nate", "2026-11-12")).toBe("nothing yet");
    expect(cardioWeekLine(data, "gabriel", "2026-11-08")).toBeNull();
  });

  it("a walk's distance never reaches running mileage", () => {
    expect(runWeek(data, "nate", "2026-11-08").miles).toBeCloseTo(16.5);
    expect(runWeek(data, "nate", "2026-11-08").runs).toHaveLength(3);
  });
});
