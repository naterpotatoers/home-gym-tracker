import { apiWrite } from "@/lib/api/handler";
import { duplicateRoutine } from "@/lib/ops/routines";

export const POST = apiWrite<{ id: string }>(async ({ id }) => duplicateRoutine(id), { status: 201 });
