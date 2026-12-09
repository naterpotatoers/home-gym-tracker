"use server";

import { redirect } from "next/navigation";
import { formSafely, safely, type ActionResult } from "../action-result";
import { supabase } from "../db/client";
import { clientProfileToRow, clientToRow } from "../db/mappers";
import { slugId } from "../ids";
import { localTodayIso } from "../periods";
import { parseProfile } from "../forms";
import type { FormResult } from "../form-result";
import { assertNoRefs, revalidateAll, run, runMatched } from "./_helpers";

// Every action here returns its failure (action-result.ts): a thrown
// message never reaches a production browser.

/** Add a person, then land on their Progress tab. */
export async function createClient(formData: FormData): Promise<FormResult> {
  return formSafely(async () => {
    const profile = parseProfile(formData);
    if ("error" in profile) return profile;
    const id = slugId("c", profile.firstName);
    const row = clientToRow({
      id,
      ...profile,
      lastName: "",
      status: "active",
      joinDate: localTodayIso(),
      isTrainer: false,
    });
    await run("adding client", supabase.from("clients").insert(row));
    revalidateAll();
    redirect(`/users?client=${encodeURIComponent(id)}`);
  });
}

export async function updateClient(
  clientId: string,
  formData: FormData,
): Promise<FormResult> {
  return formSafely(async () => {
    // The color the person already has stays valid even if it's no longer a
    // preset — re-saving a profile must never be what wipes it.
    const current = await run(
      "loading client",
      supabase.from("clients").select("color").eq("id", clientId).maybeSingle(),
    );
    const profile = parseProfile(formData, (current as { color: string | null } | null)?.color);
    if ("error" in profile) return profile;
    await runMatched(
      "updating client",
      supabase.from("clients").update(clientProfileToRow(profile)).eq("id", clientId).select("id"),
    );
    revalidateAll();
    return null;
  });
}

/** Remove a person with no history — the "throwaway test user" path. Anyone
 *  with logged data is refused; discard/delete that first (or keep them and
 *  set status inactive). */
export async function deleteClient(clientId: string): Promise<ActionResult> {
  return safely(async () => {
    await assertNoRefs(
      "sessions",
      "client_id",
      clientId,
      "This client has workout sessions — discard those first.",
    );
    await assertNoRefs(
      "assignments",
      "client_id",
      clientId,
      "This client has program assignments — remove those first.",
    );
    await assertNoRefs(
      "weigh_ins",
      "client_id",
      clientId,
      "This client has body weight entries — delete those first.",
    );
    await assertNoRefs(
      "food_logs",
      "client_id",
      clientId,
      "This client has food log entries — delete those first.",
      { optionalTable: true },
    );
    await assertNoRefs(
      "runs",
      "client_id",
      clientId,
      "This client has runs — delete those first.",
      { optionalTable: true },
    );
    await assertNoRefs(
      "walks",
      "client_id",
      clientId,
      "This client has walks — delete those first.",
      { optionalTable: true },
    );
    await assertNoRefs(
      "bp_readings",
      "client_id",
      clientId,
      "This client has blood pressure readings — delete those first.",
      { optionalTable: true },
    );
    // runMatched: an id that isn't there (deleted from another tab) says so.
    await runMatched(
      "deleting client",
      supabase.from("clients").delete().eq("id", clientId).select("id"),
    );
    revalidateAll();
    redirect("/users");
  });
}
