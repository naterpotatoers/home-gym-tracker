"use server";

import { redirect } from "next/navigation";
import * as ops from "../ops/programs";
import { revalidateAll } from "./_helpers";
import { formText } from "../forms";

export async function createProgram(formData: FormData): Promise<void> {
  const id = await ops.createProgram(formText(formData, "name"));
  revalidateAll();
  redirect(`/programs/${id}`);
}

export async function duplicateProgram(programId: string): Promise<void> {
  const id = await ops.duplicateProgram(programId);
  revalidateAll();
  redirect(`/programs/${id}`);
}

export async function updateProgramInfo(
  programId: string,
  patch: { name: string; notes: string },
): Promise<void> {
  await ops.updateProgramInfo(programId, patch);
  revalidateAll();
}

export async function addWeek(programId: string, copyFromWeek?: number): Promise<void> {
  await ops.addWeek(programId, copyFromWeek);
  revalidateAll();
}

export async function duplicateWeek(programId: string, week: number): Promise<void> {
  await ops.duplicateWeek(programId, week);
  revalidateAll();
}

export async function removeWeek(programId: string, week: number): Promise<void> {
  await ops.removeWeek(programId, week);
  revalidateAll();
}

export async function setProgramDay(
  programId: string,
  week: number,
  dayOfWeek: number,
  routineId: string,
): Promise<void> {
  await ops.setProgramDay(programId, week, dayOfWeek, routineId);
  revalidateAll();
}

export async function clearProgramDay(
  programId: string,
  week: number,
  dayOfWeek: number,
): Promise<void> {
  await ops.clearProgramDay(programId, week, dayOfWeek);
  revalidateAll();
}

export async function deleteProgram(programId: string): Promise<void> {
  await ops.deleteProgram(programId);
  revalidateAll();
  redirect("/programs");
}

export async function createAssignment(formData: FormData): Promise<void> {
  await ops.createAssignment({
    programId: formText(formData, "programId"),
    clientId: formText(formData, "clientId"),
    startDate: formText(formData, "startDate"),
  });
  revalidateAll();
}

export async function restartAssignment(assignmentId: string): Promise<void> {
  await ops.restartAssignment(assignmentId);
  revalidateAll();
}

export async function updateAssignmentStatus(assignmentId: string, status: string): Promise<void> {
  await ops.updateAssignmentStatus(assignmentId, status);
  revalidateAll();
}

export async function deleteAssignment(assignmentId: string): Promise<void> {
  await ops.deleteAssignment(assignmentId);
  revalidateAll();
}
