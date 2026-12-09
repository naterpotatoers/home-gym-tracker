import { apiWrite, jsonBody } from "@/lib/api/handler";
import { createAssignment } from "@/lib/ops/programs";
import { parseAssignmentBody } from "@/lib/api-bodies";

/** `{ programId, clientId, startDate }` — the person's other active
 *  assignment completes in the same transaction. */
export const POST = apiWrite(
  async (_params, request) => createAssignment(parseAssignmentBody(await jsonBody(request))),
  { status: 201 },
);
