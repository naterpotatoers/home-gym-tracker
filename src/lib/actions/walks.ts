"use server";

import { formSafely, safely, type ActionResult } from "../action-result";
import { supabase } from "../db/client";
import { assertClientId, isMissingTable } from "../db/guards";
import { walkToRow } from "../db/mappers";
import type { FormResult } from "../form-result";
import { formText, parseWalkForm } from "../forms";
import { newId } from "../ids";
import { revalidateAll, runMatched } from "./_helpers";

const MISSING_TABLE =
  "Walks need the database update — run supabase/migrations/2026-12-08-walks.sql in the Supabase SQL editor.";

/** Hand-logged walk: minutes, plus miles and how it felt when given. */
export async function logWalk(formData: FormData): Promise<FormResult> {
  return formSafely(async () => {
    const clientId = formText(formData, "clientId");
    await assertClientId(clientId);
    const form = parseWalkForm(formData);
    if ("error" in form) return form;
    const { error } = await supabase
      .from("walks")
      .insert(walkToRow({ id: newId("walk"), clientId, ...form }));
    if (isMissingTable(error)) return { error: MISSING_TABLE };
    if (error) throw new Error(`logging walk: ${error.message}`);
    revalidateAll();
    return null;
  });
}

export async function deleteWalk(id: string): Promise<ActionResult> {
  return safely(async () => {
    await runMatched("deleting walk", supabase.from("walks").delete().eq("id", id).select("id"));
    revalidateAll();
  });
}
