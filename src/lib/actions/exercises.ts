"use server";

import { redirect } from "next/navigation";
import * as ops from "../ops/exercises";
import type { ExercisePayload } from "../validate";
import { revalidateAll } from "./_helpers";
import { formText } from "../forms";

export async function createExercise(formData: FormData): Promise<void> {
  const id = await ops.createExercise({
    name: formText(formData, "name"),
    pattern: formText(formData, "pattern"),
    metricType: formText(formData, "metricType"),
    isCompound: formData.get("isCompound") === "on",
  });
  revalidateAll();
  redirect(`/exercises?exercise=${id}`);
}

export async function saveExercise(exerciseId: string, payload: ExercisePayload): Promise<void> {
  await ops.saveExercise(exerciseId, payload);
  revalidateAll();
}

export async function deleteExercise(exerciseId: string): Promise<void> {
  await ops.deleteExercise(exerciseId);
  revalidateAll();
  redirect("/exercises");
}

export async function importSeedExercises(): Promise<void> {
  await ops.importSeedExercises();
  revalidateAll();
}

export async function resyncSeedCatalogScores(): Promise<void> {
  await ops.resyncSeedCatalogScores();
  revalidateAll();
}
