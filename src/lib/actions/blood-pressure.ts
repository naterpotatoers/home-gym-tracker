"use server";

import { formSafely, safely, type ActionResult } from "../action-result";
import { supabase } from "../db/client";
import { assertClientId, isMissingTable } from "../db/guards";
import { bpReadingToRow } from "../db/mappers";
import type { FormResult } from "../form-result";
import { parseBpForm } from "../forms";
import { newId } from "../ids";
import { revalidateAll, runMatched } from "./_helpers";

const MISSING_TABLE =
  "Blood pressure needs the database update — run supabase/migrations/2026-12-08-blood-pressure.sql in the Supabase SQL editor.";

/** One reading off the cuff, for the day picked on the Log tab. */
export async function logBpReading(clientId: string, formData: FormData): Promise<FormResult> {
  return formSafely(async () => {
    await assertClientId(clientId);
    const form = parseBpForm(formData);
    if ("error" in form) return form;
    const { error } = await supabase
      .from("bp_readings")
      .insert(bpReadingToRow({ id: newId("bp"), clientId, ...form }));
    if (isMissingTable(error)) return { error: MISSING_TABLE };
    if (error) throw new Error(`logging blood pressure: ${error.message}`);
    revalidateAll();
    return null;
  });
}

export async function deleteBpReading(id: string): Promise<ActionResult> {
  return safely(async () => {
    await runMatched(
      "deleting blood pressure reading",
      supabase.from("bp_readings").delete().eq("id", id).select("id"),
    );
    revalidateAll();
  });
}
