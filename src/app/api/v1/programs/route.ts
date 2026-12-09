import { programList } from "@/lib/api-model";
import { apiRead, apiWrite, jsonBody } from "@/lib/api/handler";
import { loadGymData } from "@/lib/db/snapshot";
import { createProgram } from "@/lib/ops/programs";
import { parseStringField } from "@/lib/api-bodies";

export const GET = apiRead(async () => programList(await loadGymData()));

/** `{ name }` → a one-week program. */
export const POST = apiWrite(
  async (_params, request) => createProgram(parseStringField(await jsonBody(request), "name", "program")),
  { status: 201 },
);
