import { routineDetail } from "@/lib/api-model";
import { apiRead, apiWrite, jsonBody } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";
import { deleteRoutine, saveRoutine } from "@/lib/ops/routines";
import { parseRoutineBody } from "@/lib/api-bodies";

type Params = { id: string };

export const GET = apiRead<Params>(async ({ id }) => routineDetail(await loadGymData(), id));

/** Replace the whole routine: `{ name, notes, rows }` (rows as GET returns them). */
export const PUT = apiWrite<Params>(async ({ id }, request) => {
  const body = parseRoutineBody(await jsonBody(request), id, "replace");
  return saveRoutine(id, { name: body.name!, notes: body.notes! }, body.rows!, { checkNewVariants: true });
});

export const DELETE = apiWrite<Params>(async ({ id }) => deleteRoutine(id));
