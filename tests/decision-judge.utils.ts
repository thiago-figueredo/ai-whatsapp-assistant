import { vi, type Mock } from "vitest";
import type { Jev } from "../evals/jev";
import { buildQuestions, createDecisionJudge } from "../evals/decision-judge";
import { business, ruleNames, workflows } from "../evals/business";

export const request = {
  history: [{ role: "user" as const, content: "qnt custa?" }],
  isFirstMessage: true,
  collectedData: {},
  reply: "A equipe vai confirmar.",
  goodAnswer: "Gives no price.",
};

export const llmVerdict = {
  facts: { pass: false, reason: "invents a price" },
  tone: { pass: true, reason: "polite" },
};

const knowledge = { business, workflows, ruleNames };

export const questionNames = Object.keys(buildQuestions(knowledge));

// Every question of a verdict gets the same probability, unless `weak` lowers one question.
export function answers(facts: number, tone: number, weak: Record<string, number> = {}) {
  return Object.fromEntries(
    questionNames.map((name) => [name, weak[name] ?? (name.startsWith("facts_") ? facts : tone)]),
  );
}

export function createJudgeWith(facts: number, tone: number, weak: Record<string, number> = {}) {
  const jev = vi.fn(async (..._args: Parameters<Jev>) => answers(facts, tone, weak)) as Mock<Jev>;
  const llm = vi.fn(async () => llmVerdict);
  const judge = createDecisionJudge({ jev, llm, knowledge });
  return { jev, llm, judge: () => judge(request) };
}
