import { describe, expect, it } from "vitest";
import { seedSnapshot } from "./data/seed-snapshot";
import { buildGymData } from "./gym-data";
import type { Walk } from "./types";
import {
  lastWalkMiles,
  walkerSummary,
  walkLog,
  walksFor,
  walkTally,
  walkTallyLabel,
} from "./walking";

const walk = (o: Partial<Walk>): Walk => ({
  id: "walk_x",
  clientId: "lidia",
  date: "2026-11-07",
  durationSeconds: 45 * 60,
  distanceMiles: null,
  felt: null,
  notes: "",
  ...o,
});

// Weeks: Mon 2026-10-26, Mon 2026-11-02.
const data = buildGymData({
  ...seedSnapshot(),
  walksSource: "database",
  walks: [
    walk({ id: "a", date: "2026-11-02", distanceMiles: 2.2, felt: "good" }), // Mon
    walk({ id: "b", date: "2026-11-04", durationSeconds: 50 * 60, distanceMiles: 2.2 }), // Wed
    walk({ id: "c", date: "2026-11-08", durationSeconds: 40 * 60, notes: "windy" }), // Sun
    walk({ id: "d", date: "2026-11-01", durationSeconds: 30 * 60 }), // Sun of the week before
    walk({ id: "e", date: "2026-11-03", clientId: "nate", distanceMiles: 3 }),
  ],
});

describe("walksFor", () => {
  it("only that person's walks, newest first", () => {
    expect(walksFor(data, "lidia").map((w) => w.id)).toEqual(["c", "b", "a", "d"]);
    expect(walksFor(data, "gabriel")).toEqual([]);
  });
});

describe("walk tallies", () => {
  it("counts minutes always, miles only over the walks that have them", () => {
    const tally = walkTally(walksFor(data, "lidia").filter((w) => w.date >= "2026-11-02"));
    expect(tally).toEqual({ walks: 3, seconds: 135 * 60, miles: 4.4, withDistance: 2 });
    expect(walkTallyLabel(tally)).toBe("3 walks · 2 h 15 min · 4.4 mi over 2 of 3 walks");
  });

  it("gives plain miles when every walk has a distance, and none when no walk does", () => {
    expect(walkTallyLabel(walkTally([walk({ distanceMiles: 2 }), walk({ distanceMiles: 2.5 })]))).toBe(
      "2 walks · 1 h 30 min · 4.5 mi",
    );
    expect(walkTallyLabel(walkTally([walk({})]))).toBe("1 walk · 45 min");
  });
});

describe("walkerSummary", () => {
  it("tallies the Monday-week and charts weekly minutes, oldest first", () => {
    const summary = walkerSummary(data, "lidia", "2026-11-08", 2);
    expect(summary.week).toBe("3 walks · 2 h 15 min · 4.4 mi over 2 of 3 walks");
    expect(summary.weekly.map((w) => w.minutes)).toEqual([30, 135]);
  });

  it("has no week line before the first walk of the week", () => {
    expect(walkerSummary(data, "lidia", "2026-11-12", 2).week).toBeNull();
  });
});

describe("lastWalkMiles", () => {
  it("is the most recent walk's distance as entered — blank when it had none", () => {
    expect(lastWalkMiles(data, "nate")).toBe(3);
    // Lidia's newest walk (c) has no distance, though older ones do.
    expect(lastWalkMiles(data, "lidia")).toBeNull();
    expect(lastWalkMiles(data, "gabriel")).toBeNull();
  });
});

describe("walkLog", () => {
  it("groups walks into Monday-weeks, newest first, and leaves empty weeks out", () => {
    const log = walkLog(data, "lidia", "2026-11-08");
    expect(log.map((w) => w.weekStart)).toEqual(["2026-11-02", "2026-10-26"]);
    expect(log[0].walks.map((w) => w.id)).toEqual(["c", "b", "a"]);
    expect(log[0].walks[0]).toMatchObject({ minutes: "40 min", miles: null, notes: "windy" });
    expect(log[0].walks[2]).toMatchObject({ minutes: "45 min", miles: "2.2 mi", felt: "good" });
    expect(log[1].tally).toBe("1 walk · 30 min");
  });
});
