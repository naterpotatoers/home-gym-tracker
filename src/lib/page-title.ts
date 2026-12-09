import "server-only";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { loadGymData } from "./db/snapshot";
import type { GymData } from "./gym-data";

/**
 * A page's title read from the snapshot — a program's, routine's or person's
 * name — for `generateMetadata`. The page's own `loadGymData()` is the same
 * per-request read, so this costs nothing extra.
 *
 * A failed load gives no title (the app's name stays) and leaves the failure
 * to the page, where error.tsx can show it; an id that isn't there gives no
 * title either, and the page answers with notFound().
 */
export async function snapshotTitle(
  pick: (data: GymData) => string | null | undefined,
): Promise<Metadata> {
  try {
    const title = pick(await loadGymData());
    return title ? { title } : {};
  } catch (e) {
    unstable_rethrow(e);
    return {};
  }
}
