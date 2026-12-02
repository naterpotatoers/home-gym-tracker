import { apiWrite } from "@/lib/api/handler";
import { resyncSeedCatalogScores } from "@/lib/ops/exercises";

/** "Re-sync built-ins": add missing seed exercises/variants, overwrite
 *  built-in scores, aliases and cues. */
export const POST = apiWrite(async () => resyncSeedCatalogScores());
