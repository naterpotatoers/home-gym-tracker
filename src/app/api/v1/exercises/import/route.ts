import { apiWrite } from "@/lib/api/handler";
import { importSeedExercises } from "@/lib/ops/exercises";

/** Add-only import of the seed catalog (the /exercises Import button). */
export const POST = apiWrite(async () => importSeedExercises());
