import { patchRow, rowIndex, swapsVariant } from "@/lib/api-model";
import { apiWrite, jsonBody } from "@/lib/api/handler";
import { readRoutine, readRowVariant, saveRoutine } from "@/lib/ops/routines";
import { parsePositiveInt, parseRowPatch } from "@/lib/api-bodies";

type Params = { id: string; n: string };

/** Edit row n (1-based, as the editor numbers rows) with any subset of row
 *  fields. Changing exerciseId/modalityId is a swap: band role and mode
 *  follow the new variant unless given. The routine saves whole. */
export const PATCH = apiWrite<Params>(async ({ id, n }, request) => {
  const patch = parseRowPatch(await jsonBody(request));
  const { routine, rows } = await readRoutine(id);
  const index = rowIndex(rows, parsePositiveInt(n, "row"));
  const row = rows[index];
  const variant = swapsVariant(row, patch)
    ? await readRowVariant(patch.exerciseId ?? row.exerciseId, patch.modalityId ?? row.modalityId)
    : null;
  const next = rows.with(index, patchRow(row, patch, variant));
  return saveRoutine(id, routine, next);
});

/** Remove row n — no confirm() dialog here; the rest renumber. */
export const DELETE = apiWrite<Params>(async ({ id, n }) => {
  const { routine, rows } = await readRoutine(id);
  const index = rowIndex(rows, parsePositiveInt(n, "row"));
  return saveRoutine(id, routine, rows.toSpliced(index, 1));
});
