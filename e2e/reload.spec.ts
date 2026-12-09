import { expect, test } from "./fixtures";
import { SoloRunner } from "./pages/session";
import { plannedSessionId, setsOf } from "./support/db";
import { bringToFront, failSetSaves, holdSetSaves, sendToBackground } from "./support/network";

const setsDone = async (sessionId: string) => (await setsOf(sessionId)).filter((s) => s.completed).length;

test.describe("a reload never loses work", () => {
  test("a bike readout whose save never landed is restored and saved", async ({ world, launcher, runner, page }) => {
    await launcher.start([world.alpha], { routine: world.routine.name, warmup: true });
    const sessionId = (await plannedSessionId(world.alpha.id))!;

    const saves = await holdSetSaves(page);
    await runner.current.fillBike({ avgWatts: 201, calories: 29 });
    await expect.poll(() => saves.count).toBeGreaterThan(0); // the save was attempted, and is stuck
    saves.stopHolding();
    await page.reload();

    await expect(runner.current.readout("avg watts")).toHaveValue("201");
    await expect
      .poll(async () => (await setsOf(sessionId)).find((s) => s.exercise_id === "echo_bike")?.avg_watts)
      .toBe(201);
  });

  test("an exercise added just before a reload is still there", async ({ world, launcher, runner, page }) => {
    await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
    const sessionId = (await plannedSessionId(world.alpha.id))!;
    const pushUp = world.name("push_up");

    const saves = await holdSetSaves(page);
    await runner.addExercise(pushUp);
    await expect.poll(() => saves.count).toBeGreaterThan(0);
    saves.stopHolding();
    await page.reload();

    await expect
      .poll(async () => (await setsOf(sessionId)).filter((s) => s.exercise_id === "push_up").length)
      .toBeGreaterThan(0);
    const positions = (await setsOf(sessionId)).map((s) => s.position);
    expect(positions).toEqual(positions.map((_, i) => i + 1));
  });

  // The snapshot is shared by every tab on a session. A tab that did nothing
  // used to write its (old) list into it on the way out — and the tab doing
  // the logging then "restored" that list over its own sets on reload.
  test("an idle second tab on the session can't undo what the first one logged", async ({
    world,
    launcher,
    runner,
    page,
  }) => {
    await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
    const sessionId = (await plannedSessionId(world.alpha.id))!;

    const idle = await page.context().newPage();
    await idle.goto(page.url());
    await expect(new SoloRunner(idle).current.root).toBeVisible();

    await runner.logCurrent(1);
    await expect.poll(() => setsDone(sessionId)).toBe(1);

    // The idle tab leaves: it has nothing unsaved, so nothing of its to protect.
    await idle.goto("/");
    await idle.close();

    // The logging tab was evicted in the background (Safari does this with
    // no event at all) and loads again — a fresh page, since a reload would
    // let it re-write its own list on the way out.
    const back = await page.context().newPage();
    await back.goto(page.url());
    await new SoloRunner(back).logCurrent(1); // the NEXT set — the first is still logged
    await expect.poll(() => setsDone(sessionId)).toBe(2);
  });
});

test.describe("a failed save is never silent, and never stuck on screen", () => {
  test("an edit whose save failed as the tab went to the background still gets saved", async ({
    world,
    launcher,
    runner,
    page,
  }) => {
    await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
    const sessionId = (await plannedSessionId(world.alpha.id))!;
    const firstWeight = async () => (await setsOf(sessionId))[0]?.weight_lbs;

    const saves = await failSetSaves(page);
    await runner.current.weight.fill("135");
    await sendToBackground(page); // flushes the edit — into a dead connection
    await expect.poll(() => saves.count).toBeGreaterThan(0);
    await expect(runner.alert(/fail/i)).toBeVisible();

    saves.stopFailing();
    await bringToFront(page);
    // The one retry carries it; nothing else was touched.
    await expect.poll(firstWeight, { timeout: 15_000 }).toBe(135);
    await expect(runner.alert(/fail/i)).toBeHidden();
  });

  test("a save error goes away once a later save has stored everything", async ({
    world,
    launcher,
    runner,
    page,
  }) => {
    await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
    const sessionId = (await plannedSessionId(world.alpha.id))!;

    const saves = await failSetSaves(page);
    await runner.logCurrent(1);
    // The row's save fails, and so does its one retry a few seconds later.
    await expect.poll(() => saves.count, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
    await expect(runner.alert(/fail/i)).toBeVisible();

    saves.stopFailing();
    await runner.addExercise(world.name("push_up")); // a whole-list save that lands
    await expect.poll(() => setsDone(sessionId)).toBe(1);
    await expect(runner.alert(/fail/i)).toBeHidden();
  });
});
