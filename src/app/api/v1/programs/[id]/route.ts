import { programDetail } from "@/lib/api-model";
import { apiRead, apiWrite, jsonBody } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";
import { deleteProgram, updateProgramInfo } from "@/lib/ops/programs";
import { parseProgramInfoBody } from "@/lib/api-bodies";

type Params = { id: string };

export const GET = apiRead<Params>(async ({ id }) => programDetail(await loadGymData(), id));

/** `{ name?, notes? }` — the field left out keeps its value. */
export const PATCH = apiWrite<Params>(async ({ id }, request) => {
  const patch = parseProgramInfoBody(await jsonBody(request));
  const current = (await loadGymData()).programById.get(id);
  if (!current) throw new Error(`Program ${id} not found.`);
  return updateProgramInfo(id, {
    name: patch.name ?? current.name,
    notes: patch.notes ?? current.notes,
  });
});

export const DELETE = apiWrite<Params>(async ({ id }) => deleteProgram(id));
