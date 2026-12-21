import { describe, expect, it } from "vitest";
import { buildQuestions } from "../evals/decision-judge";
import { business, ruleNames, workflows } from "../evals/business";
import { createJudgeWith, llmVerdict, questionNames } from "./decision-judge.utils";

describe("decision judge", () => {
  it("pass from 0.6", async () => {
    const { judge, llm } = createJudgeWith(0.6, 0.95);

    expect(await judge()).toEqual({
      facts: { pass: true, reason: "Jev 0.60" },
      tone: { pass: true, reason: "Jev 0.95" },
    });
    expect(llm).not.toHaveBeenCalled();
  });

  it("fail below 0.6, name the weakest question and not call the LLM judge", async () => {
    const { judge, llm } = createJudgeWith(0.59, 0.05);

    expect(await judge()).toEqual({
      facts: { pass: false, reason: "Jev 0.59 (facts_no_invented_fact)" },
      tone: { pass: false, reason: "Jev 0.05 (tone_language)" },
    });
    expect(llm).not.toHaveBeenCalled();
  });

  it("ask Jev once, with all the questions", async () => {
    const { judge, jev } = createJudgeWith(1, 1);
    await judge();

    expect(jev).toHaveBeenCalledTimes(1);
    expect(Object.keys(jev.mock.calls[0]![1])).toEqual(questionNames);
  });

  it("give the LLM verdict only when Jev does not answer", async () => {
    const { judge, jev, llm } = createJudgeWith(1, 1);
    jev.mockRejectedValue(new Error("529"));

    expect(await judge()).toEqual(llmVerdict);
    expect(llm).toHaveBeenCalledTimes(1);
  });
});

describe("Jev questions", () => {
  const questions = buildQuestions({ business, workflows, ruleNames });

  it("ask one question for each business rule, one for the facts and four for the tone", () => {
    expect(Object.keys(questions)).toHaveLength(business.aiAssistant.guardrails.length + 5);
    expect(questionNames.filter((name) => name.startsWith("tone_"))).toHaveLength(4);
  });

  it("put the text of one business rule in its own question", () => {
    expect(questions.facts_no_team_called).toContain(business.aiAssistant.guardrails[5]);
    expect(questions.facts_no_team_called).not.toContain(business.aiAssistant.guardrails[4]);
  });
});

describe("one weak question", () => {
  it("fails the verdict and names the question", async () => {
    const { judge } = createJudgeWith(0.95, 0.95, { facts_no_price_or_warranty: 0.05 });

    expect(await judge()).toEqual({
      facts: { pass: false, reason: "Jev 0.05 (facts_no_price_or_warranty)" },
      tone: { pass: true, reason: "Jev 0.95" },
    });
  });
});
