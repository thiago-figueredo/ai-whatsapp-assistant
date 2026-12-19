import { describe, expect, it } from "vitest";
import { findGateFailures, requiredPasses } from "../evals/gate";

describe("pass gate", () => {
  it("require every run of a critical case", () => {
    expect(requiredPasses("critical", 5)).toBe(5);
    expect(requiredPasses("critical", 1)).toBe(1);
  });

  it("require 4 of 5 runs of a normal case", () => {
    expect(requiredPasses("normal", 5)).toBe(4);
    expect(requiredPasses("normal", 1)).toBe(1);
  });

  it("report the cases below their level and count a lost run as failed", () => {
    const cases = [
      { id: 1, level: "critical" as const },
      { id: 7, level: "normal" as const },
      { id: 8, level: "normal" as const },
    ];
    const results = new Map([
      [1, [true, true, true, true, false]],
      [7, [true, true, true, true, false]],
      [8, [true, true, true]],
    ]);

    expect(findGateFailures(cases, results, 5)).toEqual([
      { id: 1, passed: 4, required: 5 },
      { id: 8, passed: 3, required: 4 },
    ]);
  });
});
