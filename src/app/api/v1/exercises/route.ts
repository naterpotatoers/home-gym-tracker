import { exerciseList } from "@/lib/api-model";
import { apiRead, apiWrite, jsonBody } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";
import { createExercise } from "@/lib/ops/exercises";
import { parseNewExerciseBody } from "@/lib/api-bodies";

export const GET = apiRead(async () => exerciseList(await loadGymData()));

/** `{ name, pattern, metricType?, isCompound? }` — then PUT scores/variants. */
export const POST = apiWrite(
  async (_params, request) => createExercise(parseNewExerciseBody(await jsonBody(request))),
  { status: 201 },
);
