import type { APIRequestContext } from "@playwright/test";
import type { MirrorBoard } from "../src/lib/mirror";
import { expect, test } from "./fixtures";
import { plannedSessionId } from "./support/db";

/**
 * GET /api/v1/mirror — what the wall mirror polls. Needs GYM_API_TOKEN in the
 * server's environment and here: .env.local supplies both locally, and CI's
 * e2e job sets a throwaway one for the app it starts. Without one the spec
 * skips itself rather than fail.
 */
const token = process.env.GYM_API_TOKEN;

// At file level, so the `world` fixture never writes its rows to the live
// database for a test that is going to skip.
// eslint-disable-next-line playwright/no-skipped-test -- skipped only where no token is set
test.skip(!token, "GYM_API_TOKEN is not set");

async function board(request: APIRequestContext, query = ""): Promise<MirrorBoard> {
  const response = await request.get(`/api/v1/mirror${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as MirrorBoard;
}

test("mirror endpoint: follows a running session and hides test people by default", async ({
  world,
  launcher,
  runner,
  request,
}) => {
  const { alpha } = world;
  const squat = world.name("squat");

  await test.step("refuses a caller without the token", async () => {
    expect((await request.get("/api/v1/mirror")).status()).toBe(401);
  });

  await launcher.start([alpha], { routine: world.routine.name, warmup: false });
  const sessionId = await plannedSessionId(alpha.id);
  expect(sessionId).not.toBeNull();
  const mine = async (query: string) => (await board(request, query)).sessions.find((s) => s.id === sessionId);

  await test.step("the session is on the board only when test people are asked for", async () => {
    expect(await mine("")).toBeUndefined();
    const session = await mine("?test=1");
    expect(session).toMatchObject({
      clientId: alpha.id,
      name: alpha.firstName,
      routine: world.routine.name,
      done: 0,
      total: 10,
    });
    const first = session!.sets[0];
    expect(session!.currentId).toBe(first.id);
    expect(first).toMatchObject({ exercise: squat, setNumber: 1, setCount: 3, completed: false, restAfter: 30 });
    // The plan until it is logged: the row's range and RIR, last time's load.
    expect(first.target).toMatch(/5–6 reps/);
    expect(first.target).toMatch(/100 lb/);
    expect(first.target).toMatch(/RIR 2/);
    // Superset partners take turns: pull-up, calf raise, pull-up, calf raise.
    expect(session!.sets.slice(6).map((s) => s.exercise)).toEqual([
      world.name("pull_up"),
      world.name("calf_raise"),
      world.name("pull_up"),
      world.name("calf_raise"),
    ]);
    // No rest between partners within a round; the row's rest after each
    // round (and after the last, while earlier sets are unfinished).
    expect(session!.sets.slice(6).map((s) => s.restAfter)).toEqual([null, 30, null, 30]);
  });

  await test.step("logging a set moves the current set on", async () => {
    const before = (await mine("?test=1"))!;
    await runner.expectCurrent(squat);
    await runner.current.log();
    // The save is debounced on the iPad, so the board catches up shortly.
    await expect
      .poll(async () => (await mine("?test=1"))?.done, { timeout: 15_000 })
      .toBe(1);
    const after = (await mine("?test=1"))!;
    expect(after.sets[0]).toMatchObject({ id: before.sets[0].id, completed: true });
    expect(after.currentId).toBe(before.sets[1].id);
    expect(after.sets[0].target).not.toMatch(/RIR|–/); // now the record, not the plan
    expect(after.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  await test.step("a discarded session leaves the board", async () => {
    await runner.discard();
    await expect.poll(async () => (await mine("?test=1")) === undefined, { timeout: 15_000 }).toBe(true);
  });
});
