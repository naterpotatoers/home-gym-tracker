import { apiWrite, jsonBody } from "@/lib/api/handler";
import { addWeek } from "@/lib/ops/programs";
import { parseAddWeekBody } from "@/lib/api-bodies";

/** Append a week: empty, or `{ copyFromWeek }`'s layout. */
export const POST = apiWrite<{ id: string }>(async ({ id }, request) =>
  addWeek(id, parseAddWeekBody(await jsonBody(request))),
);
