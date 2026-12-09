import { expect, test, type Page } from "@playwright/test";
import type { Person } from "../support/world";

/**
 * The home launcher. Real people can be pre-checked (anyone with a program
 * day today), so starting a test workout first un-checks everyone who isn't
 * in the test — and asserts that before pressing Start, so a test can never
 * open a session for a real person.
 */
export class Launcher {
  constructor(private readonly page: Page) {}

  /** Open the launcher and leave exactly `people` checked. With a `routine`
   *  each gets that plan; without one they keep the plan the launcher offers
   *  (a session to resume, when they have one). */
  private async choose(people: Person[], routine?: string) {
    await this.page.goto("/");
    const wanted = new Set(people.map((p) => p.firstName));
    const roster = this.page.getByRole("listitem").filter({
      has: this.page.getByRole("combobox", { name: /'s plan$/ }),
    });
    await expect(roster.first()).toBeVisible();

    for (const row of await roster.all()) {
      const plan = row.getByRole("combobox", { name: /'s plan$/ });
      const name = ((await plan.getAttribute("aria-label")) ?? "").replace(/'s plan$/, "");
      const box = row.getByRole("checkbox");
      if (wanted.has(name)) {
        if (routine !== undefined) await plan.selectOption({ label: routine });
        await expect(box).toBeChecked(); // picking a plan (or a session to resume) checks the person
      } else if (await box.isChecked()) {
        await row.getByText(name, { exact: true }).click(); // the label toggles it
        await expect(box).not.toBeChecked();
      }
    }
    // Safety: exactly the test people are about to start.
    await expect(this.page.getByRole("checkbox", { checked: true, name: /^(?!Bike warm-up)/ })).toHaveCount(
      people.length,
    );
  }

  /** Home, with only `person` checked and their unfinished session as the
   *  plan — ready to press the button, but not pressed. */
  async readyToResume(person: Person) {
    await test.step(`open the launcher to resume ${person.firstName}'s session`, async () => {
      await this.choose([person]);
      await expect(this.page.getByRole("button", { name: /^Resume .*workout/ })).toBeEnabled();
    });
  }

  async pressResume() {
    await this.page.getByRole("button", { name: /^Resume .*workout/ }).click();
  }

  /** A failure message beside the Start button (announced as an alert). */
  alert(text: RegExp) {
    return this.page.getByRole("alert").filter({ hasText: text });
  }

  async start(people: Person[], { routine, warmup }: { routine: string; warmup: boolean }) {
    await test.step(`start ${routine} for ${people.map((p) => p.firstName).join(", ")}`, async () => {
      await this.choose(people, routine);

      const warmupBox = this.page.getByRole("checkbox", { name: /Bike warm-up/ });
      if ((await warmupBox.isChecked()) !== warmup) await this.page.getByText("Bike warm-up").click();
      await expect(warmupBox).toBeChecked({ checked: warmup });

      const label = people.length === 1 ? /^Start .*workout/ : `Start group workout (${people.length})`;
      await this.page.getByRole("button", { name: label }).click();
      // Start writes every session + its sets before redirecting — allow for a
      // slow runner rather than flaking.
      await expect(this.page).toHaveURL(people.length === 1 ? /\/workout\/session\// : /\/workout\/group\/board/, {
        timeout: 30_000,
      });
    });
  }
}
