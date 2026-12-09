"use server";

import { formSafely, safely, type ActionResult } from "../action-result";
import { supabase } from "../db/client";
import { assertClientId } from "../db/guards";
import { weighInToRow } from "../db/mappers";
import type { FormResult } from "../form-result";
import { parseWeighInForm } from "../forms";
import { newId } from "../ids";
import { revalidateAll, run, runMatched } from "./_helpers";

export async function createWeighIn(
  clientId: string,
  formData: FormData,
): Promise<FormResult> {
  return formSafely(async () => {
    await assertClientId(clientId);
    const form = parseWeighInForm(formData);
    if ("error" in form) return form;
    await run(
      "logging weigh-in",
      supabase.from("weigh_ins").insert(weighInToRow({ id: newId("wi"), clientId, ...form })),
    );
    revalidateAll();
    return null;
  });
}

export async function deleteWeighIn(id: string): Promise<ActionResult> {
  return safely(async () => {
    await runMatched(
      "deleting weigh-in",
      supabase.from("weigh_ins").delete().eq("id", id).select("id"),
    );
    revalidateAll();
  });
}
