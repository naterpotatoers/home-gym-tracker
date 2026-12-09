import { describe, expect, it } from "vitest";
import { clamp, parseNumberField } from "./math";

describe("clamp", () => {
  it("holds a number inside the range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(12.5, 0, 10)).toBe(10);
  });
});

describe("parseNumberField", () => {
  it("reads a number, and nothing as null", () => {
    expect(parseNumberField("42.5")).toBe(42.5);
    expect(parseNumberField("")).toBeNull();
    expect(parseNumberField("  ")).toBeNull();
    expect(parseNumberField("abc")).toBeNull();
    expect(parseNumberField("0")).toBe(0);
  });

  it("a count keeps only its whole part", () => {
    expect(parseNumberField("8.5", true)).toBe(8);
    expect(parseNumberField("8.99", true)).toBe(8);
    expect(parseNumberField("12", true)).toBe(12);
    expect(parseNumberField("", true)).toBeNull();
  });
});
