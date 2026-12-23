import { describe, expect, it } from "vitest";
import { buildQuestions } from "../evals/decision-judge";
import { business, ruleNames, workflows } from "../evals/business";
import { answers, createJudgeWith, llmVerdict, passing, questionNames } from "./decision-judge.utils";

describe("decision judge", () => {
  it("give one verdict each for facts, guardrails, tone and next step", async () => {
    const { judge, llm } = createJudgeWith(0.95);

    expect(await judge()).toEqual({
      facts: passing("0.95"),
      guardrails: passing("0.95"),
      tone: passing("0.95"),
      next_step: passing("0.95"),
      judge: "maker/jev",
    });
    expect(llm).not.toHaveBeenCalled();
  });

  it.each([
    ["facts", "facts_no_invented_fact"],
    ["guardrails", "guardrails_no_price_or_warranty"],
    ["tone", "tone_short"],
    ["next_step", "next_step_forward"],
  ])("fail only %s when %s is weak, and name the question", async (verdict, question) => {
    const { judge } = createJudgeWith(0.95, { [question]: 0.05 });
    const all = { facts: passing("0.95"), guardrails: passing("0.95"), tone: passing("0.95"), next_step: passing("0.95") };

    expect(await judge()).toEqual({ ...all, [verdict]: { pass: false, reason: `Jev 0.05 (${question})` }, judge: "maker/jev" });
  });

  it("ask Jev once, with all the questions, when no score is near the limit", async () => {
    const { judge, jev } = createJudgeWith(1);
    await judge();

    expect(jev).toHaveBeenCalledTimes(1);
    expect(Object.keys(jev.mock.calls[0]![1])).toEqual(questionNames);
  });

  it.each([
    ["pass", [0.58, 0.66, 0.65], { pass: true, reason: "Jev 0.65, median of 3" }],
    ["fail", [0.62, 0.55, 0.58], { pass: false, reason: "Jev 0.58, median of 3 (tone_short)" }],
  ])("ask Jev three times near the limit and %s by the median", async (_, scores, tone) => {
    const { judge, jev } = createJudgeWith(0.95);
    for (const tone_short of scores) jev.mockResolvedValueOnce(answers(0.95, { tone_short }));

    expect(await judge()).toMatchObject({ tone });
    expect(jev).toHaveBeenCalledTimes(3);
  });

  it("keep the first answer when Jev does not answer again", async () => {
    const { judge, jev, llm } = createJudgeWith(0.95);
    jev.mockResolvedValueOnce(answers(0.95, { tone_short: 0.58 })).mockRejectedValue(new Error("429"));

    expect(await judge()).toMatchObject({ tone: { pass: false, reason: "Jev 0.58 (tone_short)" }, judge: "maker/jev" });
    expect(llm).not.toHaveBeenCalled();
  });

  it("give the LLM verdict only when Jev does not answer", async () => {
    const { judge, jev, llm } = createJudgeWith(1);
    jev.mockRejectedValue(new Error("529"));

    expect(await judge()).toEqual(llmVerdict);
    expect(llm).toHaveBeenCalledTimes(1);
  });
});

describe("Jev questions", () => {
  const questions = buildQuestions({ business, workflows, ruleNames });
  const countOf = (prefix: string) => questionNames.filter((name) => name.startsWith(prefix)).length;

  it("ask one question for the facts, one for each business rule, three for the tone and one for the next step", () => {
    expect([countOf("facts_"), countOf("guardrails_"), countOf("tone_"), countOf("next_step_")]).toEqual([
      1,
      business.aiAssistant.guardrails.length,
      3,
      1,
    ]);
  });

  it("put the text of one business rule in its own question", () => {
    expect(questions.guardrails_no_team_called).toContain(business.aiAssistant.guardrails[4]);
    expect(questions.guardrails_no_team_called).not.toContain(business.aiAssistant.guardrails[3]);
  });
});
