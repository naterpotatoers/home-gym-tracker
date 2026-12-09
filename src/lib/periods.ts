/**
 * THE date module. Two blessed forms only: display/storage dates are GYM-ZONE
 * ISO strings (yyyy-mm-dd via en-CA in GYM_TZ), regression math uses UTC day
 * numbers (utcDay) — never mix them. ISO-string helpers below anchor to UTC
 * internally so they behave identically on any host; only the wall clock
 * (`new Date()`) ever passes through GYM_TZ.
 */

/** The gym's wall clock. Vercel runs the server in UTC; "today" and the
 *  weekday must be computed in the gym's zone, never the process zone.
 *  NEXT_PUBLIC_ so the value inlines identically into server and client
 *  bundles (this module is imported by 'use client' components too). */
const GYM_TZ = process.env.NEXT_PUBLIC_GYM_TZ ?? "America/Los_Angeles";

/** Whether `text` is a real calendar day written YYYY-MM-DD. The shape alone
 *  isn't enough: 2026-02-31 and 2026-13-01 have it, and Postgres refuses
 *  both with a raw error (as it does year 0000). */
export function isCalendarDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith("0000")) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  // An impossible day either fails to parse or rolls over into the next month.
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === text;
}

export function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  // Safe here (and only here): the Date is UTC-anchored, not a wall clock.
  return date.toISOString().slice(0, 10);
}

/** Weekday of an ISO day in the schema's numbering: 1 = Monday .. 7 = Sunday. */
export function isoDow(iso: string): number {
  return ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/** Monday of the week containing the date — the schema's week starts Monday. */
/** Whether `iso` falls in the Monday-week starting `weekStart`. */
export function inMondayWeek(iso: string, weekStart: string): boolean {
  return iso >= weekStart && iso < addDaysIso(weekStart, 7);
}

/** "Week of Nov 2" — the year appears when it isn't todayIso's. */
export function weekOfLabel(weekStart: string, todayIso?: string): string {
  return `Week of ${shortDayLabel(weekStart, todayIso)}`;
}

/** "Sat Nov 7" — the year appears when it isn't todayIso's. */
export function weekdayDateLabel(iso: string, todayIso?: string): string {
  return `${DAY_LABELS[isoDow(iso) - 1]} ${shortDayLabel(iso, todayIso)}`;
}

export function mondayOf(iso: string): string {
  return addDaysIso(iso, -(isoDow(iso) - 1));
}

/** A wall-clock instant as the gym's yyyy-mm-dd — the blessed conversion;
 *  never use `toISOString().slice(0, 10)` on a wall clock (a day off every
 *  evening) or bare `toLocaleDateString` (the process zone, UTC on Vercel). */
export function localIso(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: GYM_TZ });
}

export function localTodayIso(): string {
  return localIso(new Date());
}

/** Human label for a gym-zone ISO day — "Tuesday, August 5". Display only. */
export function localDayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** "Oct 23" — compact gym-zone day for dense lists. Pass `todayIso` in
 *  history lists so an older year reads "Oct 23, 2025". Display only. */
export function shortDayLabel(iso: string, todayIso?: string): string {
  const otherYear = todayIso !== undefined && iso.slice(0, 4) !== todayIso.slice(0, 4);
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(otherYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** "today" / "3d ago" / "2 wk ago" / "4 mo ago" — coarse recency for list
 *  rows. Future dates read as "today"; pure UTC-day math. */
export function relativeDayLabel(iso: string, todayIso: string): string {
  const days = utcDay(todayIso) - utcDay(iso);
  if (days <= 0) return "today";
  if (days < 14) return `${days}d ago`;
  if (days < 60) return `${Math.floor(days / 7)} wk ago`;
  if (days < 730) return `${Math.floor(days / 30)} mo ago`;
  return `${Math.floor(days / 365)} yr ago`;
}

/** Whole years between two ISO days — pure string math, no Date. */
export function ageOnIso(dobIso: string, asOfIso: string): number {
  return (
    Number(asOfIso.slice(0, 4)) -
    Number(dobIso.slice(0, 4)) -
    (asOfIso.slice(5) < dobIso.slice(5) ? 1 : 0)
  );
}

/** Weekday labels in the schema's numbering — index with `dayOfWeek - 1`. */
export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** "3:07" — countdown/elapsed display for whole seconds. */
export function mmss(totalSeconds: number): string {
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

/** "1:05:20" / "42:07" — a run's moving time. */
export function hmmss(totalSeconds: number): string {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${mmss(s % 3600).padStart(5, "0")}` : mmss(s);
}

/** "45 min" / "1 h 15 min" / "2 h" — a walk's length, to the minute. */
export function minutesLabel(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** The gym's wall-clock time as "HH:MM" (24 h) — the wire format of a
 *  time-of-day, the same footing as the local ISO dates. */
export function localTimeHm(date: Date = new Date()): string {
  return date.toLocaleTimeString("en-GB", {
    timeZone: GYM_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** "07:30" → "7:30 AM", "19:05" → "7:05 PM". */
export function timeLabel(hm: string): string {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Parse a typed duration — "42:07", "1:05:20", or plain minutes "42" —
 *  into whole seconds; null when it isn't one. */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const nums = parts.map(Number);
  const seconds =
    nums.length === 1
      ? nums[0] * 60
      : nums.length === 2
        ? nums[0] * 60 + nums[1]
        : nums[0] * 3600 + nums[1] * 60 + nums[2];
  if (nums.length > 1 && nums.slice(1).some((n) => n >= 60)) return null;
  return seconds > 0 ? Math.round(seconds) : null;
}

/** Days since epoch, in UTC — immune to DST and local offsets. For trend
 *  math only, never display. */
export function utcDay(date: string): number {
  return new Date(`${date}T00:00:00Z`).getTime() / 86_400_000;
}

/** Which 1-based program week a date falls in, clamped into the program —
 *  before the start it's week 1, past the end it stays on the final week
 *  (check `programEnded` before offering that week's days). */
export function currentProgramWeek(
  assignment: { startDate: string },
  program: { weeks: number },
  todayIso: string,
): number {
  const elapsed = Math.floor((utcDay(todayIso) - utcDay(assignment.startDate)) / 7);
  return Math.min(Math.max(elapsed + 1, 1), Math.max(program.weeks, 1));
}

/** True once every scheduled week is behind us: from day `weeks × 7` after
 *  the start date on, the program has run its length and stops serving days. */
export function programEnded(
  assignment: { startDate: string },
  program: { weeks: number },
  todayIso: string,
): boolean {
  return utcDay(todayIso) >= utcDay(assignment.startDate) + Math.max(program.weeks, 1) * 7;
}
