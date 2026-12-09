import { apiWrite, jsonBody } from "@/lib/api/handler";
import { deleteAssignment, updateAssignmentStatus } from "@/lib/ops/programs";
import { parseStringField } from "@/lib/api-bodies";

type Params = { id: string };

/** `{ status: "active" | "paused" | "completed" }`. */
export const PATCH = apiWrite<Params>(async ({ id }, request) =>
  updateAssignmentStatus(id, parseStringField(await jsonBody(request), "status", "assignment")),
);

/** Refused when it has logged workouts (mark it completed instead). */
export const DELETE = apiWrite<Params>(async ({ id }) => deleteAssignment(id));
