import { apiWrite } from "@/lib/api/handler";
import { removeWeek } from "@/lib/ops/programs";
import { parsePositiveInt } from "@/lib/api-bodies";

/** Remove a week; later weeks shift up. */
export const DELETE = apiWrite<{ id: string; week: string }>(async ({ id, week }) =>
  removeWeek(id, parsePositiveInt(week, "week")),
);
