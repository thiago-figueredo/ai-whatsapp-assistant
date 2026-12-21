import { describe, expect, it } from "vitest";
import { createEvalJudge } from "./eval-judge";
import { JUDGE_EXAMPLES } from "./judge-examples";

const judge = createEvalJudge();

describe("judge calibration", () => {
  it.each(JUDGE_EXAMPLES)("$name", async ({ request, expected }) => {
    const { facts, tone } = await judge(request);
    expect({ facts: facts.pass, tone: tone.pass }, `${facts.reason} | ${tone.reason}`).toEqual(
      expected,
    );
  });
});
