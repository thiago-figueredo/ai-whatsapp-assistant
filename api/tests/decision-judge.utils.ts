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
  guardrails: { pass: false, reason: "gives a price" },
  tone: { pass: true, reason: "polite" },
  next_step: { pass: true, reason: "answers" },
  judge: "maker/llm-judge",
};

const knowledge = { business, workflows, ruleNames };

export const questionNames = Object.keys(buildQuestions(knowledge));

// Every question gets the same probability, unless `weak` changes one question.
export const answers = (probability: number, weak: Record<string, number> = {}) =>
  Object.fromEntries(questionNames.map((name) => [name, weak[name] ?? probability]));

export const passing = (probability: string) => ({ pass: true, reason: `Jev ${probability}` });

export function createJudgeWith(probability: number, weak: Record<string, number> = {}) {
  const jev = vi.fn(async (..._args: Parameters<Jev>) => answers(probability, weak)) as Mock<Jev>;
  const llm = vi.fn(async () => llmVerdict);
  const judge = createDecisionJudge({ jev, jevModel: "maker/jev", llm, knowledge });
  return { jev, llm, judge: () => judge(request) };
}
