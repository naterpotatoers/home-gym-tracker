import { insertRow, newRow } from "@/lib/api-model";
import { apiWrite, jsonBody } from "@/lib/api/handler";
import { readRoutine, readRowVariant, saveRoutine } from "@/lib/ops/routines";
import { parseNewRowBody } from "@/lib/api-bodies";

type Params = { id: string };

/** Add a row: `{ row: { exerciseId, modalityId, ...fields }, at? }`. Unset
 *  fields take the editor's defaults for that variant; `at` is the 1-based
 *  position (default: last). */
export const POST = apiWrite<Params>(
  async ({ id }, request) => {
    const { row, at } = parseNewRowBody(await jsonBody(request));
    const { routine, rows } = await readRoutine(id);
    const variant = await readRowVariant(row.exerciseId!, row.modalityId!);
    if (!variant) throw new Error(`${row.exerciseId} has no ${row.modalityId} variant.`);
    return saveRoutine(id, routine, insertRow(rows, newRow(id, variant, row), at));
  },
  { status: 201 },
);
