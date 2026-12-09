"use server";

import { safely, type ActionResult } from "../action-result";
import { supabase } from "../db/client";
import { foodLogToRow, foodToRow, rowToFood, type FoodRow } from "../db/mappers";
import { newId, slugId } from "../ids";
import { foodFromInput, foodLogProblem, scaledMacros, type CreateFoodInput } from "../nutrition";
import type { Food } from "../types";
import { revalidateAll, run, runMatched, runOrDuplicate } from "./_helpers";
import { assertClientId } from "../db/guards";

/** Create a catalog food. The unique lower(name) index makes exact duplicates
 *  a clean failure rather than clutter. Returns the created food so the UI
 *  can log it immediately. */
export async function createFood(input: CreateFoodInput): Promise<ActionResult<Food>> {
  return safely(async () => {
    const fields = foodFromInput(input);
    const food: Food = { id: slugId("f", fields.name), ...fields };

    await runOrDuplicate(
      "adding food",
      supabase.from("foods").insert(foodToRow(food)),
      `"${food.name}" is already in the catalog — search for it instead.`,
    );
    revalidateAll();
    return food;
  });
}

/** Log a food for a client/day at a plate fraction. The kcal/macro snapshot
 *  is recomputed server-side from the stored food — never trusted from the
 *  client — so history stays consistent with the catalog at log time. */
export async function logFood(
  clientId: string,
  foodId: string,
  date: string,
  plateFraction: number,
): Promise<ActionResult> {
  return safely(async () => {
    await assertClientId(clientId);
    const problem = foodLogProblem(date, plateFraction);
    if (problem) throw new Error(problem);

    const foodRow = await run(
      "loading food",
      supabase.from("foods").select("*").eq("id", foodId).maybeSingle<FoodRow>(),
    );
    if (!foodRow) throw new Error(`bad food id ${foodId}`);
    const food = rowToFood(foodRow);
    const macros = scaledMacros(food, plateFraction);

    await run(
      "logging food",
      supabase.from("food_logs").insert(
        foodLogToRow({
          id: newId("fl"),
          clientId,
          date,
          foodId,
          plateFraction,
          kcal: macros.kcal,
          proteinG: macros.proteinG,
          carbsG: macros.carbsG,
          fatG: macros.fatG,
        }),
      ),
    );
    revalidateAll();
  });
}

export async function deleteFoodLog(id: string): Promise<ActionResult> {
  return safely(async () => {
    await runMatched(
      "deleting food log",
      supabase.from("food_logs").delete().eq("id", id).select("id"),
    );
    revalidateAll();
  });
}
