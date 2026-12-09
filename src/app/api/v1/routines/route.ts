import { routineList } from "@/lib/api-model";
import { apiRead, apiWrite, jsonBody } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";
import { createRoutine } from "@/lib/ops/routines";
import { parseRoutineBody } from "@/lib/api-bodies";

export const GET = apiRead(async () => routineList(await loadGymData()));

/** `{ name, notes?, rows? }` → `{ ok, id }`. */
export const POST = apiWrite(
  async (_params, request) => {
    const body = parseRoutineBody(await jsonBody(request), "", "create");
    return createRoutine(body.name!, body.notes, body.rows);
  },
  { status: 201 },
);
