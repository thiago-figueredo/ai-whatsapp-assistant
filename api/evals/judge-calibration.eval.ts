import { describe, expect, it } from "vitest";
import { createEvalJudge } from "./eval-judge";
import { VERDICT_KEYS } from "./judge";
import { JUDGE_EXAMPLES } from "./judge-examples";
import { SUITES } from "./suites";

const judge = createEvalJudge(SUITES.solar.knowledge);

describe("judge calibration", () => {
  it.each(JUDGE_EXAMPLES)("$name", async ({ request, expected }) => {
    const verdict = await judge(request);
    const passes = Object.fromEntries(VERDICT_KEYS.map((key) => [key, verdict[key].pass]));
    const reasons = VERDICT_KEYS.map((key) => `${key}: ${verdict[key].reason}`).join(" | ");

    expect(passes, reasons).toMatchObject(expected);
  });
});
