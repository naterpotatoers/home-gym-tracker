import { CLIENT_COLORS } from "./data/clients";
import { parseDuration } from "./periods";
import { isRunKind } from "./running";
import type { ClientProfile, RunKind, SessionCondition } from "./types";
import { isExperienceLevel, isGoal, isIsoDate, isSessionCondition } from "./validate";

/**
 * Form parsing — pure, so the server actions stay thin and the rules stay
 * testable. A parser returns the typed (camelCase) fields or a user-facing
 * `{ error }` the form shows inline; row shapes are the mappers' job.
 */

/** What a server action reads a form through — FormData satisfies it. */
export type FormFields = { get(name: string): FormDataEntryValue | null };

/** One field as text, "" when absent. Not trimmed — callers decide. */
export function formText(form: FormFields, name: string): string {
  return String(form.get(name) ?? "");
}

/** The launcher's "Bike warm-up" checkbox (src/lib/warmup.ts). */
export const BIKE_WARMUP_FIELD = "bike_warmup";

/** Checked → "on"; an unchecked checkbox is simply absent from the form. */
export function parseBikeWarmup(form: FormFields): boolean {
  return form.get(BIKE_WARMUP_FIELD) === "on";
}

export type RunForm = {
  date: string;
  distanceMiles: number;
  durationSeconds: number;
  kind: RunKind;
  notes: string;
};

/** The hand-log run form: miles + moving time ("42:07" / "1:05:20"); pace is
 *  derived, never stored. */
export function parseRunForm(form: FormFields): RunForm | { error: string } {
  const text = (name: string) => formText(form, name).trim();
  const date = text("date");
  const miles = Number(text("miles"));
  // Checked as it will be stored: 0.004 is above zero but rounds to 0.00,
  // which the table refuses.
  const distanceMiles = Math.round(miles * 100) / 100;
  const durationSeconds = parseDuration(text("time"));
  const kind = text("kind") || "easy";
  if (!isIsoDate(date)) return { error: "Pick a valid date." };
  if (!Number.isFinite(miles) || distanceMiles <= 0 || miles > 200) {
    return { error: "Distance must be between 0.01 and 200 miles." };
  }
  if (durationSeconds === null || durationSeconds <= 0 || durationSeconds > 48 * 3600) {
    return { error: "Time looks off — use 42:07 or 1:05:20." };
  }
  if (!isRunKind(kind)) return { error: "Pick a run type." };
  return {
    date,
    distanceMiles,
    durationSeconds,
    kind,
    notes: text("notes"),
  };
}

const PRESET_COLORS = new Set<string>(CLIENT_COLORS.map((c) => c.hex));

/** Validate the profile form. Returns a user-facing message instead of
 *  throwing — the forms show it inline via useActionState. `currentColor`
 *  (the person's stored color) stays valid even when it isn't a preset. */
export function parseProfile(
  form: FormFields,
  currentColor: string | null = null,
): ClientProfile | { error: string } {
  const text = (name: string) => formText(form, name);
  const firstName = text("firstName").trim();
  const dateOfBirth = text("dateOfBirth");
  const heightInches = Number(form.get("heightInches") ?? 0);
  const experienceLevel = text("experienceLevel");
  const goal = text("goal");
  const color = text("color");
  const notes = text("notes").trim();

  if (!firstName) return { error: "A client needs a name." };
  if (!isIsoDate(dateOfBirth)) return { error: "Pick a date of birth." };
  if (!Number.isFinite(heightInches) || heightInches < 24 || heightInches > 96) {
    return { error: "Height must be between 24 and 96 inches." };
  }
  if (!isExperienceLevel(experienceLevel)) return { error: "Pick an experience level." };
  if (!isGoal(goal)) return { error: "Pick a goal." };
  if (color !== "" && !PRESET_COLORS.has(color) && color !== currentColor) {
    return { error: "Pick one of the preset colors." };
  }

  return { firstName, dateOfBirth, heightInches, experienceLevel, goal, color: color || null, notes };
}

/** The Log tab's body-weight line. */
export function parseWeighInForm(
  form: FormFields,
): { date: string; bodyweightLbs: number } | { error: string } {
  const date = formText(form, "date");
  const raw = formText(form, "bodyweightLbs").trim();
  const bodyweightLbs = Number(raw);
  if (!isIsoDate(date)) return { error: "Pick a valid date." };
  if (raw === "" || !Number.isFinite(bodyweightLbs) || bodyweightLbs < 50 || bodyweightLbs > 1000) {
    return { error: "Body weight must be between 50 and 1000 lb." };
  }
  return { date, bodyweightLbs };
}

export type WalkForm = {
  date: string;
  durationSeconds: number;
  /** Null when left blank — the distance isn't known. */
  distanceMiles: number | null;
  felt: SessionCondition | null;
  notes: string;
};

/** The "Log walk" form: plain minutes (not mm:ss — "1:05" would read as 65
 *  seconds), miles only when known, and optionally how it felt. */
export function parseWalkForm(form: FormFields): WalkForm | { error: string } {
  const text = (name: string) => formText(form, name).trim();
  const date = text("date");
  const rawMinutes = text("minutes");
  const minutes = Number(rawMinutes);
  const rawMiles = text("miles");
  const miles = Number(rawMiles);
  // As it will be stored — see parseRunForm.
  const distanceMiles = Math.round(miles * 100) / 100;
  const rawFelt = text("felt");
  if (!isIsoDate(date)) return { error: "Pick a valid date." };
  if (rawMinutes === "" || !Number.isFinite(minutes) || minutes < 1 || minutes > 600) {
    return { error: "Minutes must be a number between 1 and 600." };
  }
  if (rawMiles !== "" && (!Number.isFinite(miles) || distanceMiles <= 0 || miles > 50)) {
    return { error: "Miles must be between 0.01 and 50 — or leave it blank." };
  }
  let felt: SessionCondition | null = null;
  if (rawFelt !== "") {
    if (!isSessionCondition(rawFelt)) return { error: "Pick how it felt." };
    felt = rawFelt;
  }
  return {
    date,
    durationSeconds: Math.round(minutes * 60),
    distanceMiles: rawMiles === "" ? null : distanceMiles,
    felt,
    notes: text("notes"),
  };
}

export type BpForm = {
  date: string;
  /** "HH:MM", or null when left blank. */
  time: string | null;
  systolic: number;
  diastolic: number;
  pulse: number | null;
  notes: string;
};

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/** The Log tab's blood-pressure line: the two numbers off the cuff, with
 *  pulse and time when noted. Whole numbers only, in the ranges the database
 *  also checks. */
export function parseBpForm(form: FormFields): BpForm | { error: string } {
  const text = (name: string) => formText(form, name).trim();
  const whole = (raw: string) => (/^\d+$/.test(raw) ? Number(raw) : NaN);
  const date = text("date");
  const time = text("time");
  const systolic = whole(text("systolic"));
  const diastolic = whole(text("diastolic"));
  const rawPulse = text("pulse");
  const pulse = whole(rawPulse);
  if (!isIsoDate(date)) return { error: "Pick a valid date." };
  if (time !== "" && !TIME_OF_DAY.test(time)) return { error: "Time looks off — use 7:30 AM." };
  if (!(systolic >= 50 && systolic <= 300)) {
    return { error: "The top number (SYS) must be a whole number between 50 and 300." };
  }
  if (!(diastolic >= 20 && diastolic <= 200)) {
    return { error: "The bottom number (DIA) must be a whole number between 20 and 200." };
  }
  if (diastolic >= systolic) {
    return { error: "The top number should be higher than the bottom one — check they aren't swapped." };
  }
  if (rawPulse !== "" && !(pulse >= 20 && pulse <= 250)) {
    return { error: "Pulse must be a whole number between 20 and 250 — or leave it blank." };
  }
  return {
    date,
    time: time === "" ? null : time.slice(0, 5),
    systolic,
    diastolic,
    pulse: rawPulse === "" ? null : pulse,
    notes: text("notes"),
  };
}
