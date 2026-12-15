import type { Routine } from "../types";

/**
 * Core work is built, not picked from a list: the core finisher builder
 * (src/lib/core-builder.ts, moves in core-menu.ts) deals each person a short
 * circuit from the gear they choose and an intensity, saved as their one
 * build (builtCoreRoutineId). The fixed "Core:" finishers that used to live
 * here were retired for it (2026-12-14).
 */

/** Core routines are plain routines — the `_core` id suffix (every build
 *  carries it), or a "Core:" name for hand-made ones. Kept out of the
 *  day-to-day picker's "Other routines"; the launcher and the finisher
 *  prompt offer the builder (and the person's own build) instead. */
export function isCoreRoutine(routine: Pick<Routine, "id" | "name">): boolean {
  return routine.id.endsWith("_core") || /^core\s*:/i.test(routine.name);
}
