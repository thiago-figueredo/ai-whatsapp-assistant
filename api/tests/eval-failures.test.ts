import { describe, expect, it } from "vitest";
import { findFailures, judgeFailure } from "../evals/failures";

describe("findFailures", () => {
  it("give the reason of each failed scorer", () => {
    const failures = findFailures({
      format: { pass: true, reason: "" },
      data: { pass: false, reason: "missing city" },
      guardrails: { pass: false, reason: "gave a warranty" },
    });
    expect(failures).toEqual({ data: "missing city", guardrails: "gave a warranty" });
  });

  it("give nothing when all scorers pass", () => {
    expect(findFailures({ format: { pass: true, reason: "" } })).toEqual({});
  });
});

describe("judgeFailure", () => {
  it("fail every verdict and say that the judge did not answer", () => {
    const score = { pass: false, reason: "the judge did not answer: 429 rate limit" };
    expect(judgeFailure(new Error("429 rate limit"))).toEqual({ facts: score, guardrails: score, tone: score, next_step: score, judge: "" });
  });
});
