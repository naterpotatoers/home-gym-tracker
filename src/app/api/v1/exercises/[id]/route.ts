import { exerciseDetail } from "@/lib/api-model";
import { apiRead, apiWrite, jsonBody } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";
import { deleteExercise, saveExercise } from "@/lib/ops/exercises";
import { parseExercisePayloadBody } from "@/lib/api-bodies";

type Params = { id: string };

export const GET = apiRead<Params>(async ({ id }) => exerciseDetail(await loadGymData(), id));

/** The whole exercise as GET returns it (name, aliases, cues, scores,
 *  variants) — the editor's save, same role-score rules. */
export const PUT = apiWrite<Params>(async ({ id }, request) =>
  saveExercise(id, parseExercisePayloadBody(await jsonBody(request))),
);

export const DELETE = apiWrite<Params>(async ({ id }) => deleteExercise(id));
