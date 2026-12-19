import { describe, expect, it } from "vitest";
import { createLlmJudge } from "./llm-judge";
import { JUDGE_EXAMPLES } from "./judge-examples";

const judge = createLlmJudge();

describe("judge calibration", () => {
  it.each(JUDGE_EXAMPLES)("$name", async ({ request, expected }) => {
    const { facts, tone } = await judge(request);
    expect({ facts: facts.pass, tone: tone.pass }, `${facts.reason} | ${tone.reason}`).toEqual(
      expected,
    );
  });
});
