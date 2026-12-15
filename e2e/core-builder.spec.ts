import { expect, test } from "./fixtures";
import { CoreBuilderDialog } from "./pages/core-builder";
import { plannedSessionId, routineRowsOf, sessionsOf } from "./support/db";

const buildId = (clientId: string) => `r_${clientId}_built_core`;

test("core finisher: build at the end of a workout, run it as one superset, survive a reload", async ({
  page,
  world,
  launcher,
  runner,
}) => {
  const { alpha } = world;
  await launcher.start([alpha], { routine: world.routine.name, warmup: false });

  let moves: string[] = [];

  await test.step("finish the lifting, then Build a core finisher… → Hard, floor only", async () => {
    await runner.logToCheckIn();
    await runner.openCoreBuilder();
    moves = await new CoreBuilderDialog(page).build({ intensity: "Hard", gear: [], confirm: "Add to workout" });
    expect(moves).toHaveLength(4);
  });

  await test.step("the build is saved as alpha's routine: one superset, three rounds", async () => {
    const rows = await routineRowsOf(buildId(alpha.id));
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.superset_group === "A" && r.sets === 3)).toBe(true);
  });

  await test.step("it lands as one framed superset after the routine's, cursor on its first move", async () => {
    // The world routine's pull-up/calf pair is Superset A.
    const circuit = runner.superset("B");
    for (const move of moves) await expect(circuit.block(move).root).toBeVisible();
    await runner.expectCurrent(moves[0]);
    await expect(runner.current.handoff).toContainText(`${moves[1]} — no rest`);
    await runner.current.log();
    await runner.expectCurrent(moves[1]);
  });

  await test.step("a reload keeps it a circuit", async () => {
    await page.reload();
    await runner.expectCurrent(moves[1]);
    await expect(runner.current.handoff).toContainText(`${moves[2]} — no rest`);
  });

  await test.step("the round ends in a rest, then round 2", async () => {
    await runner.logCurrent(2);
    await runner.expectCurrent(moves[3]);
    await expect(runner.current.handoff).toContainText("rest, then round 2");
  });

  await test.step("the prompt doesn't offer a second build", async () => {
    await runner.endEarly();
    await expect(page.getByRole("combobox", { name: /Continue your workout/ })).not.toContainText(
      "Build a core finisher",
    );
  });
});

test("core workout from Home: build for one person and start it", async ({ world, launcher, runner }) => {
  const { alpha } = world;
  const moves = await launcher.startCoreBuild(alpha, { intensity: "Easy", gear: [] });
  expect(moves).toHaveLength(3);

  const sessionId = await plannedSessionId(alpha.id);
  expect((await sessionsOf(alpha.id)).find((s) => s.id === sessionId)?.routine_id).toBe(buildId(alpha.id));
  // The whole workout is the circuit, framed, starting on its first move.
  for (const move of moves) await expect(runner.superset("A").block(move).root).toBeVisible();
  await runner.expectCurrent(moves[0]);
  await expect(runner.current.handoff).toContainText(`${moves[1]} — no rest`);
});
