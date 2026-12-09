import { foodCategoryById } from "./data/food-categories";
import type { GymData } from "./gym-data";
import { nameKey, normalizeName } from "./names";
import type { ClientId, Food, FoodLog } from "./types";
import { isFoodCategoryId, isIsoDate } from "./validate";

/**
 * Pure nutrition queries — synchronous over `GymData`, like weigh-ins.ts.
 * The estimation model: a food's kcal/macros are authored for a FULL
 * single-layer 10 1/16" Dixie plate, and a log records the covered plate
 * fraction. A pie sector's area is linear in its angle, so the slider's
 * sweep fraction IS the plate fraction — no area math needed.
 */

export type Macros = {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

/** "40P / 120C / 18F" — rounded grams; `compact` drops the spaces for
 *  dense list rows. */
export function macroLabel(m: Omit<Macros, "kcal">, { compact = false } = {}): string {
  const sep = compact ? "/" : " / ";
  return [`${Math.round(m.proteinG)}P`, `${Math.round(m.carbsG)}C`, `${Math.round(m.fatG)}F`].join(sep);
}

/** A food's kcal/macros scaled to the covered plate fraction. */
export function scaledMacros(food: Food, fraction: number): Macros {
  return {
    kcal: food.plateKcal * fraction,
    proteinG: food.plateProteinG * fraction,
    carbsG: food.plateCarbsG * fraction,
    fatG: food.plateFatG * fraction,
  };
}

/** Foods whose name contains the query (case-insensitive), name-sorted.
 *  Empty query returns the whole catalog. Takes the plain array (not
 *  GymData) so the client-side search box can reuse it. */
export function searchFoods(foods: readonly Food[], query: string): Food[] {
  const q = nameKey(query);
  return foods
    .filter((f) => f.name.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Sum of the snapshot values — never recomputed from current food data. */
export function dayTotals(logs: readonly FoodLog[]): Macros {
  const out = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  for (const log of logs) {
    out.kcal += log.kcal;
    out.proteinG += log.proteinG;
    out.carbsG += log.carbsG;
    out.fatG += log.fatG;
  }
  return out;
}

export type RecentFood = {
  food: Food;
  /** The fraction from this food's most recent log — the relog prefill. */
  lastFraction: number;
};

/** Distinct foods from a client's history, most recently eaten first — the
 *  one-tap relog row. */
export function recentFoods(data: GymData, clientId: ClientId, limit = 8): RecentFood[] {
  const logs = data.foodLogs
    .filter((l) => l.clientId === clientId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const out: RecentFood[] = [];
  const seen = new Set<string>();
  for (const log of logs) {
    if (seen.has(log.foodId)) continue;
    seen.add(log.foodId);
    const food = data.foodById.get(log.foodId);
    if (!food) continue;
    out.push({ food, lastFraction: log.plateFraction });
    if (out.length >= limit) break;
  }
  return out;
}

/** Friendly fraction label: exact quarters/thirds read as "¼ plate", anything
 *  else as a percentage. */
export function fractionLabel(fraction: number): string {
  const named: [number, string][] = [
    [1, "full plate"],
    [3 / 4, "¾ plate"],
    [2 / 3, "⅔ plate"],
    [1 / 2, "½ plate"],
    [1 / 3, "⅓ plate"],
    [1 / 4, "¼ plate"],
  ];
  for (const [value, label] of named) {
    if (Math.abs(fraction - value) < 0.02) return label;
  }
  return `${Math.round(fraction * 100)}% plate`;
}

/** What the "add a food" form sends. */
export type CreateFoodInput = {
  name: string;
  category: string;
  /** Per-plate overrides; null/absent fields fall back to the category
   *  defaults (the generic plate-density estimate). */
  plateKcal?: number | null;
  plateProteinG?: number | null;
  plateCarbsG?: number | null;
  plateFatG?: number | null;
};

/** A new catalog food from the add form: the name normalized, blank macros
 *  filled from the category's defaults. Throws a readable message on a bad
 *  name, category or number. */
export function foodFromInput(input: CreateFoodInput): Omit<Food, "id"> {
  const name = normalizeName(input.name);
  if (!name) throw new Error("A food needs a name.");
  if (!isFoodCategoryId(input.category)) throw new Error(`bad category ${input.category}`);
  const defaults = foodCategoryById.get(input.category)!;

  const value = (override: number | null | undefined, fallback: number, label: string) => {
    if (override === null || override === undefined) return fallback;
    if (!Number.isFinite(override) || override < 0 || override > 10000) {
      throw new Error(`${label} must be between 0 and 10000.`);
    }
    return override;
  };

  return {
    name,
    category: input.category,
    plateKcal: value(input.plateKcal, defaults.plateKcal, "Calories"),
    plateProteinG: value(input.plateProteinG, defaults.plateProteinG, "Protein"),
    plateCarbsG: value(input.plateCarbsG, defaults.plateCarbsG, "Carbs"),
    plateFatG: value(input.plateFatG, defaults.plateFatG, "Fat"),
  };
}

/** What a food-log write can get wrong, or null. */
export function foodLogProblem(date: string, plateFraction: number): string | null {
  if (!isIsoDate(date)) return "Pick a date.";
  if (!Number.isFinite(plateFraction) || plateFraction <= 0 || plateFraction > 1) {
    return "Plate fraction must be between 0 and 1.";
  }
  return null;
}
