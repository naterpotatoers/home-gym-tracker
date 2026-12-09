import { describe, expect, it } from "vitest";
import { formText, parseBikeWarmup, parseProfile, parseRunForm, parseWeighInForm } from "./forms";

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
