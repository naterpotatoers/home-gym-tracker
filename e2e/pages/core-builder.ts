import { expect, test, type Page } from "@playwright/test";

export type CoreGearLabel = "Pull-up bar" | "Bands" | "Dumbbell" | "Hyper Pro";
const GEAR: readonly CoreGearLabel[] = ["Pull-up bar", "Bands", "Dumbbell", "Hyper Pro"];

/** The core finisher builder dialog — opened from the end-of-workout prompt
 *  or a launcher plan select. */
export class CoreBuilderDialog {
  constructor(private readonly page: Page) {}

  get root() {
    return this.page.getByRole("dialog", { name: "Core finisher" });
  }

  /** The circuit's move names, in order (each has a "Swap <name>" button). */
  async moves(): Promise<string[]> {
    const swaps = await this.root.getByRole("button", { name: /^Swap / }).all();
    return Promise.all(swaps.map(async (b) => ((await b.getAttribute("aria-label")) ?? "").replace(/^Swap /, "")));
  }

  /** Pick an intensity and exactly `gear` switched on, confirm with
   *  `confirm`, and return the moves that were saved. */
  async build({
    intensity,
    gear,
    confirm,
  }: {
    intensity: "Easy" | "Medium" | "Hard";
    gear: readonly CoreGearLabel[];
    confirm: string | RegExp;
  }): Promise<string[]> {
    return test.step(`build a ${intensity} core circuit (${gear.join(", ") || "floor only"})`, async () => {
      await expect(this.root).toBeVisible();
      const level = this.root.getByRole("button", { name: intensity, exact: true });
      await level.click();
      await expect(level).toHaveAttribute("aria-pressed", "true");
      for (const label of GEAR) {
        const chip = this.root.getByRole("button", { name: label, exact: true });
        const want = gear.includes(label) ? "true" : "false";
        if ((await chip.getAttribute("aria-pressed")) !== want) await chip.click();
        await expect(chip).toHaveAttribute("aria-pressed", want);
      }
      const moves = await this.moves();
      await this.root.getByRole("button", { name: confirm }).click();
      await expect(this.root).toBeHidden({ timeout: 15_000 });
      return moves;
    });
  }
}
