import { apiWrite } from "@/lib/api/handler";
import { duplicateProgram } from "@/lib/ops/programs";

export const POST = apiWrite<{ id: string }>(async ({ id }) => duplicateProgram(id), { status: 201 });
