import type { Verdict } from "./judge";
import type { Score } from "./scorers";

export const findFailures = (scores: Record<string, Score>) =>
  Object.fromEntries(
    Object.entries(scores)
      .filter(([, score]) => !score.pass)
      .map(([key, score]) => [key, score.reason]),
  );

export function judgeFailure(error: Error): Verdict {
  const score = { pass: false, reason: `the judge did not answer: ${error.message}` };
  return { facts: score, guardrails: score, tone: score, next_step: score, judge: "" };
}
