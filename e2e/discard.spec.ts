import { expect, test } from "./fixtures";
import { completeSessionElsewhere, discardSessionElsewhere, plannedSessionId, sessionsOf } from "./support/db";

test("discarding a solo session deletes it and returns home", async ({ world, launcher, runner, page }) => {
  await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
  const sessionId = await plannedSessionId(world.alpha.id);
  await runner.logCurrent(1);

  await runner.discard();

  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => (await sessionsOf(world.alpha.id)).some((s) => s.id === sessionId)).toBe(false);
  // Home is clean: nothing for Alpha to resume.
  await expect(page.getByRole("combobox", { name: `${world.alpha.firstName}'s plan` })).not.toContainText(
    "Resume",
  );
});

// The suite runs a production build, where a message THROWN by a server
// action never reaches the browser (React sends a digest). This is the check
// that actions return their failures: the server's own words are on screen.
test("discarding a session that was finished elsewhere says why, and keeps it", async ({
  world,
  launcher,
  runner,
  page,
}) => {
  await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
  const sessionId = (await plannedSessionId(world.alpha.id))!;
  await completeSessionElsewhere(sessionId);

  await runner.discard();

  await expect(runner.alert(/not found/i)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/workout/session/${sessionId}`));
  expect((await sessionsOf(world.alpha.id)).find((s) => s.id === sessionId)?.status).toBe("completed");
});

// The same check for a form: Start used to be a bare <form action>, so a
// failure replaced the whole page with the error screen.
test("resuming a session that was discarded elsewhere says so beside the button", async ({
  world,
  launcher,
  page,
}) => {
  await launcher.start([world.alpha], { routine: world.routine.name, warmup: false });
  const sessionId = (await plannedSessionId(world.alpha.id))!;

  await launcher.readyToResume(world.alpha);
  await discardSessionElsewhere(sessionId);
  await launcher.pressResume();

  await expect(launcher.alert(/no longer exists/i)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  // Nothing was started in its place (the world's finished history stays).
  expect(await plannedSessionId(world.alpha.id)).toBeNull();
});
