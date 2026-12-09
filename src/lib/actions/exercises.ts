"use server";

import { redirect } from "next/navigation";
import { formSafely, safely, type ActionResult } from "../action-result";
import type { FormResult } from "../form-result";
import * as ops from "../ops/exercises";
import type { ExercisePayload } from "../validate";
import { revalidateAll } from "./_helpers";
import { formText } from "../forms";

// Every action here returns its failure (action-result.ts): a thrown
// message never reaches a production browser.

export async function createExercise(formData: FormData): Promise<ActionResult> {
  return safely(async () => {
    const id = await ops.createExercise({
      name: formText(formData, "name"),
      pattern: formText(formData, "pattern"),
      metricType: formText(formData, "metricType"),
      isCompound: formData.get("isCompound") === "on",
    });
    revalidateAll();
    redirect(`/exercises?exercise=${id}`);
  });
}

export async function saveExercise(
  exerciseId: string,
  payload: ExercisePayload,
): Promise<ActionResult> {
  return safely(async () => {
    await ops.saveExercise(exerciseId, payload);
    revalidateAll();
  });
}

export async function deleteExercise(exerciseId: string): Promise<ActionResult> {
  return safely(async () => {
    await ops.deleteExercise(exerciseId);
    revalidateAll();
    redirect("/exercises");
  });
}

export async function importSeedExercises(): Promise<FormResult> {
  return formSafely(async () => {
    await ops.importSeedExercises();
    revalidateAll();
    return null;
  });
}

export async function resyncSeedCatalogScores(): Promise<FormResult> {
  return formSafely(async () => {
    await ops.resyncSeedCatalogScores();
    revalidateAll();
    return null;
  });
}
