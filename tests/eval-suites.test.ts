import { describe, expect, it } from "vitest";
import { CASES } from "../evals/cases";
import { buildQuestions } from "../evals/decision-judge";
import { buildJudgePrompt } from "../evals/judge";
import { scoreFormat } from "../evals/scorers";
import { STORE_CASES } from "../evals/store/cases";
import { SUITES } from "../evals/suites";
import { judgeRequest } from "./eval-suites.utils";

const { solar, store } = SUITES;

describe("eval suites", () => {
  it("keep the cases and the dataset of each business apart", () => {
    expect(solar).toMatchObject({ dataset: "whatsapp-ai-assistant", cases: CASES });
    expect(store).toMatchObject({ dataset: "whatsapp-ai-assistant-store", cases: STORE_CASES });
  });

  it("name every rule of each business", () => {
    for (const { knowledge } of [solar, store]) {
      expect(knowledge.ruleNames).toHaveLength(knowledge.business.aiAssistant.guardrails.length);
    }
  });

  it.each([
    [store, "(en)", "it is in English"],
    [solar, "(pt-BR)", "it is in Portuguese"],
  ])("judge the tone in the language of $dataset", ({ knowledge }, jevText, llmText) => {
    expect(buildQuestions(knowledge).tone_language).toContain(jevText);
    expect(buildJudgePrompt(judgeRequest, knowledge)).toContain(llmText);
  });

  it("do not reject English when the reply must be in English", () => {
    expect(buildQuestions(store.knowledge).tone_language).not.toContain("A text in English");
    expect(buildQuestions(solar.knowledge).tone_language).toContain("A text in English or in any other language answers no.");
  });

  it("expect English when a customer of the store writes in Portuguese", () => {
    for (const id of [113, 114]) {
      expect(STORE_CASES.find((c) => c.id === id)!.scorers.goodAnswer).toContain("in English");
    }
  });

  it("allow a list of the store fields, but not a long block that names an item", () => {
    expect(scoreFormat("Please send me:\n*Order number:*\n*Item:*\n*Reason:*", {}).pass).toBe(true);
    expect(scoreFormat("Hello.\nYou can return the item.\nThe reason does not matter.", {}).pass).toBe(false);
  });
});
