"use server";

import { redirect } from "next/navigation";
import { formSafely, safely, type ActionResult } from "../action-result";
import type { FormResult } from "../form-result";
import * as ops from "../ops/programs";
import { revalidateAll } from "./_helpers";
import { formText } from "../forms";

// Every action here returns its failure (action-result.ts): a thrown
// message never reaches a production browser.

export async function createProgram(formData: FormData): Promise<FormResult> {
  return formSafely(async () => {
    const id = await ops.createProgram(formText(formData, "name"));
    revalidateAll();
    redirect(`/programs/${id}`);
  });
}

export async function duplicateProgram(programId: string): Promise<ActionResult> {
  return safely(async () => {
    const id = await ops.duplicateProgram(programId);
    revalidateAll();
    redirect(`/programs/${id}`);
  });
}

export async function updateProgramInfo(
  programId: string,
  patch: { name: string; notes: string },
): Promise<ActionResult> {
  return safely(async () => {
    await ops.updateProgramInfo(programId, patch);
    revalidateAll();
  });
}

export async function addWeek(programId: string, copyFromWeek?: number): Promise<ActionResult> {
  return safely(async () => {
    await ops.addWeek(programId, copyFromWeek);
    revalidateAll();
  });
}

export async function duplicateWeek(programId: string, week: number): Promise<ActionResult> {
  return safely(async () => {
    await ops.duplicateWeek(programId, week);
    revalidateAll();
  });
}

export async function removeWeek(programId: string, week: number): Promise<ActionResult> {
  return safely(async () => {
    await ops.removeWeek(programId, week);
    revalidateAll();
  });
}

export async function setProgramDay(
  programId: string,
  week: number,
  dayOfWeek: number,
  routineId: string,
): Promise<ActionResult> {
  return safely(async () => {
    await ops.setProgramDay(programId, week, dayOfWeek, routineId);
    revalidateAll();
  });
}

export async function clearProgramDay(
  programId: string,
  week: number,
  dayOfWeek: number,
): Promise<ActionResult> {
  return safely(async () => {
    await ops.clearProgramDay(programId, week, dayOfWeek);
    revalidateAll();
  });
}

export async function deleteProgram(programId: string): Promise<ActionResult> {
  return safely(async () => {
    await ops.deleteProgram(programId);
    revalidateAll();
    redirect("/programs");
  });
}

export async function createAssignment(formData: FormData): Promise<ActionResult> {
  return safely(async () => {
    await ops.createAssignment({
      programId: formText(formData, "programId"),
      clientId: formText(formData, "clientId"),
      startDate: formText(formData, "startDate"),
    });
    revalidateAll();
  });
}

export async function restartAssignment(assignmentId: string): Promise<ActionResult> {
  return safely(async () => {
    await ops.restartAssignment(assignmentId);
    revalidateAll();
  });
}

export async function updateAssignmentStatus(
  assignmentId: string,
  status: string,
): Promise<ActionResult> {
  return safely(async () => {
    await ops.updateAssignmentStatus(assignmentId, status);
    revalidateAll();
  });
}

export async function deleteAssignment(assignmentId: string): Promise<ActionResult> {
  return safely(async () => {
    await ops.deleteAssignment(assignmentId);
    revalidateAll();
  });
}
