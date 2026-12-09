import { apiWrite } from "@/lib/api/handler";
import { duplicateWeek } from "@/lib/ops/programs";
import { parsePositiveInt } from "@/lib/api-bodies";

/** Insert a copy of the week right after it. */
export const POST = apiWrite<{ id: string; week: string }>(async ({ id, week }) =>
  duplicateWeek(id, parsePositiveInt(week, "week")),
);
