import { apiWrite, jsonBody } from "@/lib/api/handler";
import { clearProgramDay, setProgramDay } from "@/lib/ops/programs";
import { parsePositiveInt, parseStringField } from "@/lib/api-bodies";

type Params = { id: string; week: string; day: string };

/** Schedule `{ routineId }` on week × day (1 = Monday … 7 = Sunday). */
export const PUT = apiWrite<Params>(async ({ id, week, day }, request) =>
  setProgramDay(
    id,
    parsePositiveInt(week, "week"),
    parsePositiveInt(day, "day"),
    parseStringField(await jsonBody(request), "routineId", "day"),
  ),
);

export const DELETE = apiWrite<Params>(async ({ id, week, day }) =>
  clearProgramDay(id, parsePositiveInt(week, "week"), parsePositiveInt(day, "day")),
);
