import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { notFound, redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { formSafely, isActionFailure, safely, unwrap } from "./action-result";

/** The digest Next puts on its control-flow errors — proof one passed through
 *  untouched rather than being reported as a failure. */
async function thrownDigest(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (e) {
    return String((e as { digest?: unknown }).digest ?? "");
  }
  return "";
}

describe("safely", () => {
  it("returns the body's value", async () => {
    expect(await safely(async () => 7)).toBe(7);
    expect(await safely(async () => {})).toBeUndefined();
  });

  it("returns a thrown message as a value — a throw's text never reaches a production browser", async () => {
    const result = await safely(async () => {
      throw new Error("This client has runs — delete those first.");
    });
    expect(result).toEqual({ actionError: "This client has runs — delete those first." });
  });

  it("gives a non-Error throw the fallback text", async () => {
    const result = await safely(async () => {
      throw "boom";
    });
    expect(isActionFailure(result) && result.actionError).toMatch(/went wrong/i);
  });

  it("lets redirect() and notFound() through, so a successful action still navigates", async () => {
    expect(await thrownDigest(() => safely(async () => redirect("/programs")))).toMatch(/^NEXT_REDIRECT/);
    expect(await thrownDigest(() => safely(async () => notFound()))).toMatch(/NOT_FOUND|404/);
  });
});

describe("formSafely", () => {
  it("passes a validation result through", async () => {
    expect(await formSafely(async () => null)).toBeNull();
    expect(await formSafely(async () => ({ error: "Pick a valid date." }))).toEqual({
      error: "Pick a valid date.",
    });
  });

  it("turns a throw into the form's inline error", async () => {
    const result = await formSafely(async () => {
      throw new Error("adding client: duplicate key");
    });
    expect(result).toEqual({ error: "adding client: duplicate key" });
  });

  it("lets redirect() through", async () => {
    expect(await thrownDigest(() => formSafely(async () => redirect("/users")))).toMatch(/^NEXT_REDIRECT/);
  });
});

describe("unwrap", () => {
  it("resolves to the action's value", async () => {
    expect(await unwrap(Promise.resolve({ id: "f_rice" }))).toEqual({ id: "f_rice" });
    expect(await unwrap(Promise.resolve(null))).toBeNull();
    expect(await unwrap(Promise.resolve(undefined))).toBeUndefined();
  });

  it("throws a failure as an Error carrying the real message", async () => {
    await expect(unwrap(Promise.resolve({ actionError: "saving sets: not found" }))).rejects.toThrow(
      "saving sets: not found",
    );
  });

  it("round-trips with safely", async () => {
    const failing = safely<number>(async () => {
      throw new Error("bad reps 8.5");
    });
    await expect(unwrap(failing)).rejects.toThrow("bad reps 8.5");
    expect(await unwrap(safely(async () => 3))).toBe(3);
  });
});

describe("isActionFailure", () => {
  it("is true only for the failure shape", () => {
    expect(isActionFailure({ actionError: "x" })).toBe(true);
    expect(isActionFailure({ error: "x" })).toBe(false);
    expect(isActionFailure(null)).toBe(false);
    expect(isActionFailure(undefined)).toBe(false);
    expect(isActionFailure("actionError")).toBe(false);
    expect(isActionFailure({ actionError: 3 })).toBe(false);
  });
});

/**
 * The rule the helpers exist for, checked against the source: this bug is
 * invisible to the compiler and to `next dev` (which passes thrown messages
 * through), so a new action that just throws would look fine until deployed.
 */
describe("every server action returns its failure", () => {
  const dir = fileURLToPath(new URL("./actions/", import.meta.url));
  const files = readdirSync(dir).filter(
    (name) => name.endsWith(".ts") && !name.startsWith("_") && !name.endsWith(".test.ts"),
  );

  it("finds the action files", () => {
    expect(files.length).toBeGreaterThan(8);
  });

  for (const file of files) {
    const source = readFileSync(`${dir}${file}`, "utf8");
    const actions = source.split(/^export async function /m).slice(1);

    it(`${file} is a "use server" file with actions`, () => {
      expect(source.startsWith('"use server";')).toBe(true);
      expect(actions.length).toBeGreaterThan(0);
    });

    for (const chunk of actions) {
      const name = chunk.slice(0, chunk.indexOf("("));
      // The function's own text: up to its closing brace at column 0.
      const body = chunk.slice(0, chunk.search(/^}$/m));
      it(`${file} › ${name} wraps its body (safely / formSafely / reported)`, () => {
        expect(body).toMatch(/\b(safely|formSafely|reported)\(/);
      });
    }
  }
});
