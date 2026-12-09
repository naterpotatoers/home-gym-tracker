import { describe, expect, it } from "vitest";
import { parseBikeWarmup, parseProfile, parseRunForm } from "./forms";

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
