import type { ModalityId } from "../types";

/**
 * The moves the core finisher builder (src/lib/core-builder.ts) draws from —
 * reference data, like muscles and equipment. Each is a catalog variant
 * (exerciseId × modalityId; one missing from the live catalog just drops out)
 * tagged with the job it does in a circuit and how hard it is.
 *
 * Jobs, in circuit order — the hardest pick first while fresh, the hold last:
 *  - lower: the pelvis curls up toward the ribs (reverse crunch, leg raise)
 *  - upper: the ribs curl down toward the pelvis (curl-up, sit-up)
 *  - obliques: rotation and side bend (twist, chop, hip dip)
 *  - stability: holding still against a pull — anti-extension, anti-rotation,
 *    anti-side-bend (dead bug, plank, Pallof press)
 *
 * Levels: 1 = anyone, 2 = a trained core, 3 = hard even for a trained core.
 * Reps stay at 15 or under at every level — a harder build gets harder
 * moves and less rest, never more reps. Single-side reps and holds are per
 * side (SetLog.reps is per side). Notes are the row's one-line cue.
 */

export type CoreJob = "lower" | "upper" | "obliques" | "stability";

export const CORE_JOBS: readonly CoreJob[] = ["lower", "upper", "obliques", "stability"];

export const CORE_JOB_LABELS: Record<CoreJob, string> = {
  lower: "lower abs",
  upper: "upper abs",
  obliques: "obliques",
  stability: "stability",
};

export type CoreMove = {
  exerciseId: string;
  modalityId: ModalityId;
  job: CoreJob;
  level: 1 | 2 | 3;
  /** Rep moves: the range, per side for a single-side move. */
  reps?: readonly [min: number, max: number];
  /** Holds (time moves): seconds at easy / medium / hard, per side for a
   *  single-side hold. */
  seconds?: readonly [easy: number, medium: number, hard: number];
  note: string;
};

export const CORE_MENU: readonly CoreMove[] = [
  // Lower abs
  { exerciseId: "reverse_crunch", modalityId: "bodyweight", job: "lower", level: 1, reps: [10, 12], note: "Curl the hips off the floor — no swinging the legs." },
  { exerciseId: "flutter_kick", modalityId: "bodyweight", job: "lower", level: 1, seconds: [20, 30, 30], note: "Low back pinned; small, quick kicks." },
  { exerciseId: "mountain_climber", modalityId: "bodyweight", job: "lower", level: 2, reps: [12, 12], note: "12 total. Hips level; drive each knee to the chest." },
  { exerciseId: "hanging_knee_raise", modalityId: "bodyweight", job: "lower", level: 2, reps: [10, 12], note: "Curl the pelvis up toward the chest — no swinging." },
  { exerciseId: "hanging_leg_raise", modalityId: "bodyweight", job: "lower", level: 3, reps: [8, 10], note: "Legs long; curl the pelvis at the top. Lower slowly." },
  // Upper abs
  { exerciseId: "mcgill_curl_up", modalityId: "bodyweight", job: "upper", level: 1, reps: [6, 6], note: "Hands under the low back; lift head and shoulders, brace ~10 s." },
  { exerciseId: "sit_up", modalityId: "bodyweight", job: "upper", level: 1, reps: [12, 12], note: "Roll up one vertebra at a time; lower slowly." },
  { exerciseId: "sit_up", modalityId: "dumbbell", job: "upper", level: 2, reps: [10, 12], note: "Dumbbell hugged to the chest; roll up, lower slowly." },
  { exerciseId: "bicycle_crunch", modalityId: "bodyweight", job: "upper", level: 2, reps: [12, 12], note: "12 total, slow. Shoulder blade to the opposite knee." },
  { exerciseId: "ghd_sit_up", modalityId: "bodyweight", job: "upper", level: 3, reps: [8, 10], note: "Lower only to parallel until that's easy; sit up hard." },
  // Obliques
  { exerciseId: "russian_twist", modalityId: "bodyweight", job: "obliques", level: 1, reps: [12, 12], note: "12 total. Rotate the ribs, not just the hands." },
  { exerciseId: "russian_twist", modalityId: "dumbbell", job: "obliques", level: 2, reps: [10, 12], note: "Total reps. Turn the ribs with the dumbbell; feet down if needed." },
  { exerciseId: "woodchopper", modalityId: "band", job: "obliques", level: 2, reps: [6, 6], note: "Pivot the back foot; arms stay long. Progress by band rank." },
  { exerciseId: "side_plank_hip_dip", modalityId: "bodyweight", job: "obliques", level: 2, reps: [6, 6], note: "Dip the hip an inch, drive it back up high." },
  // Stability
  { exerciseId: "dead_bug", modalityId: "bodyweight", job: "stability", level: 1, reps: [6, 6], note: "6 per side. Low back stays pinned; exhale as you reach." },
  { exerciseId: "plank", modalityId: "bodyweight", job: "stability", level: 1, seconds: [20, 30, 30], note: "Squeeze glutes and quads; ribs down." },
  { exerciseId: "side_plank", modalityId: "bodyweight", job: "stability", level: 2, seconds: [15, 20, 20], note: "Hips high, body in one line." },
  { exerciseId: "pallof_press", modalityId: "band", job: "stability", level: 2, reps: [6, 6], note: "Press out and hold 2 s — don't let the band turn you. Progress by band rank." },
  { exerciseId: "bear_crawl", modalityId: "bodyweight", job: "stability", level: 2, seconds: [20, 30, 30], note: "Knees an inch off the floor; hips still as you crawl." },
  { exerciseId: "hollow_hold", modalityId: "bodyweight", job: "stability", level: 3, seconds: [20, 30, 30], note: "Low back pinned. Bend the knees to make it easier." },
];
