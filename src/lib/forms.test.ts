import { describe, expect, it } from "vitest";
import {
  formText,
  parseBikeWarmup,
  parseBpForm,
  parseProfile,
  parseRunForm,
  parseWalkForm,
  parseWeighInForm,
} from "./forms";

describe("parseProfile", () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    const base = {
      firstName: "Ana",
      dateOfBirth: "1990-01-01",
      heightInches: "65",
      experienceLevel: "beginner",
      goal: "strength",
      color: "",
      notes: "",
    };
    for (const [k, v] of Object.entries({ ...base, ...fields })) f.set(k, v);
    return f;
  };

  it("returns the profile fields, trimmed", () => {
    expect(parseProfile(form({ firstName: " Ana ", notes: " knee " }))).toEqual({
      firstName: "Ana",
      dateOfBirth: "1990-01-01",
      heightInches: 65,
      experienceLevel: "beginner",
      goal: "strength",
      color: null,
      notes: "knee",
    });
  });

  it("accepts presets and no color", () => {
    expect(parseProfile(form({ color: "#3987e5" }))).toMatchObject({ color: "#3987e5" });
    expect(parseProfile(form({}))).toMatchObject({ color: null });
  });

  it("rejects free hex unless it's the person's current color", () => {
    expect(parseProfile(form({ color: "#123456" }))).toEqual({
      error: "Pick one of the preset colors.",
    });
    expect(parseProfile(form({ color: "#123456" }), "#123456")).toMatchObject({ color: "#123456" });
  });

  it("validates the required fields", () => {
    expect(parseProfile(form({ firstName: " " }))).toHaveProperty("error");
    expect(parseProfile(form({ heightInches: "200" }))).toHaveProperty("error");
    expect(parseProfile(form({ goal: "bulk" }))).toHaveProperty("error");
  });
});

describe("parseRunForm", () => {
  const form = (fields: Record<string, string>) => ({ get: (k: string) => fields[k] ?? null });
  const ok = { date: "2026-11-14", miles: "5.004", time: "46:40", kind: "long", notes: " felt good " };
  it("parses a valid run", () => {
    expect(parseRunForm(form(ok))).toEqual({
      date: "2026-11-14",
      distanceMiles: 5,
      durationSeconds: 2800,
      kind: "long",
      notes: "felt good",
    });
    expect(parseRunForm(form({ ...ok, kind: "" }))).toMatchObject({ kind: "easy" });
  });
  it("rejects bad fields", () => {
    for (const bad of [{ date: "nope" }, { miles: "0" }, { miles: "abc" }, { time: "soon" }, { kind: "sprint" }]) {
      expect(parseRunForm(form({ ...ok, ...bad }))).toHaveProperty("error");
    }
  });
  // Above zero as typed, 0.00 as stored — the table's `> 0` check refused it.
  it("rejects a distance that rounds to nothing, and a day that isn't on the calendar", () => {
    expect(parseRunForm(form({ ...ok, miles: "0.004" }))).toEqual({
      error: "Distance must be between 0.01 and 200 miles.",
    });
    expect(parseRunForm(form({ ...ok, miles: "0.005" }))).toMatchObject({ distanceMiles: 0.01 });
    expect(parseRunForm(form({ ...ok, date: "2026-02-31" }))).toEqual({ error: "Pick a valid date." });
  });
});

describe("parseBikeWarmup", () => {
  const form = (entries: Record<string, string>) => ({ get: (k: string) => entries[k] ?? null });
  it("is on only when the checkbox was submitted", () => {
    expect(parseBikeWarmup(form({ bike_warmup: "on" }))).toBe(true);
    expect(parseBikeWarmup(form({}))).toBe(false);
  });
});

describe("formText", () => {
  it("reads a field as text, and an absent one as empty", () => {
    const form = { get: (k: string) => (k === "name" ? " Ana " : null) };
    expect(formText(form, "name")).toBe(" Ana ");
    expect(formText(form, "missing")).toBe("");
  });
});

describe("parseWeighInForm", () => {
  const form = (fields: Record<string, string>) => ({ get: (k: string) => fields[k] ?? null });

  it("reads a date and a weight", () => {
    expect(parseWeighInForm(form({ date: "2026-12-08", bodyweightLbs: " 182.5 " }))).toEqual({
      date: "2026-12-08",
      bodyweightLbs: 182.5,
    });
  });

  it("rejects a bad date, a blank weight and one out of range", () => {
    expect(parseWeighInForm(form({ date: "12/8", bodyweightLbs: "180" }))).toEqual({
      error: "Pick a valid date.",
    });
    for (const bodyweightLbs of ["", "abc", "49", "1001"]) {
      expect(parseWeighInForm(form({ date: "2026-12-08", bodyweightLbs }))).toEqual({
        error: "Body weight must be between 50 and 1000 lb.",
      });
    }
  });
});

describe("parseWalkForm", () => {
  const form = (fields: Record<string, string>) => ({
    get: (k: string) => ({ date: "2026-12-08", minutes: "45", ...fields })[k] ?? null,
  });

  it("reads minutes, and miles / feeling / notes when given", () => {
    expect(parseWalkForm(form({ miles: " 2.25 ", felt: "good", notes: " sunny " }))).toEqual({
      date: "2026-12-08",
      durationSeconds: 2700,
      distanceMiles: 2.25,
      felt: "good",
      notes: "sunny",
    });
  });

  it("a blank distance is unknown, never zero", () => {
    expect(parseWalkForm(form({ miles: "" }))).toMatchObject({ distanceMiles: null, felt: null });
  });

  it("wants plain minutes — a clock time would be read wrong", () => {
    for (const minutes of ["", "1:05", "abc", "0", "601"]) {
      expect(parseWalkForm(form({ minutes }))).toEqual({
        error: "Minutes must be a number between 1 and 600.",
      });
    }
  });

  it("rejects a bad date, distance or feeling", () => {
    expect(parseWalkForm(form({ date: "today" }))).toEqual({ error: "Pick a valid date." });
    expect(parseWalkForm(form({ miles: "0" }))).toHaveProperty("error");
    expect(parseWalkForm(form({ miles: "51" }))).toHaveProperty("error");
    expect(parseWalkForm(form({ miles: "0.004" }))).toHaveProperty("error"); // stored as 0.00
    expect(parseWalkForm(form({ miles: "0.01" }))).toMatchObject({ distanceMiles: 0.01 });
    expect(parseWalkForm(form({ date: "2026-11-31" }))).toEqual({ error: "Pick a valid date." });
    expect(parseWalkForm(form({ felt: "amazing" }))).toEqual({ error: "Pick how it felt." });
  });
});

describe("parseBpForm", () => {
  const form = (fields: Record<string, string>) => ({
    get: (k: string) => ({ date: "2026-12-08", systolic: "118", diastolic: "76", ...fields })[k] ?? null,
  });

  it("reads the two numbers; pulse, time and notes are optional", () => {
    expect(parseBpForm(form({}))).toEqual({
      date: "2026-12-08",
      time: null,
      systolic: 118,
      diastolic: 76,
      pulse: null,
      notes: "",
    });
    expect(parseBpForm(form({ time: "07:30", pulse: "62", notes: " after coffee " }))).toMatchObject({
      time: "07:30",
      pulse: 62,
      notes: "after coffee",
    });
  });

  it("drops the seconds a time input may send", () => {
    expect(parseBpForm(form({ time: "21:10:00" }))).toMatchObject({ time: "21:10" });
  });

  it("catches swapped numbers", () => {
    expect(parseBpForm(form({ systolic: "76", diastolic: "118" }))).toEqual({
      error: "The top number should be higher than the bottom one — check they aren't swapped.",
    });
  });

  it("rejects out-of-range and non-whole numbers, and a bad time or date", () => {
    expect(parseBpForm(form({ systolic: "49" }))).toHaveProperty("error");
    expect(parseBpForm(form({ systolic: "301" }))).toHaveProperty("error");
    expect(parseBpForm(form({ systolic: "118.5" }))).toHaveProperty("error");
    expect(parseBpForm(form({ systolic: "" }))).toHaveProperty("error");
    expect(parseBpForm(form({ diastolic: "19" }))).toHaveProperty("error");
    expect(parseBpForm(form({ pulse: "19" }))).toHaveProperty("error");
    expect(parseBpForm(form({ pulse: "sixty" }))).toHaveProperty("error");
    expect(parseBpForm(form({ time: "25:00" }))).toHaveProperty("error");
    expect(parseBpForm(form({ date: "12/8/2026" }))).toEqual({ error: "Pick a valid date." });
  });
});
