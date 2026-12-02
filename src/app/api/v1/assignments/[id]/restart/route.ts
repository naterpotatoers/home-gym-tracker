import { apiWrite } from "@/lib/api/handler";
import { restartAssignment } from "@/lib/ops/programs";

/** Run the program again from week 1, starting today. */
export const POST = apiWrite<{ id: string }>(async ({ id }) => restartAssignment(id), { status: 201 });
