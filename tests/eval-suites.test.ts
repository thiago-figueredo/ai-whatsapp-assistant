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
    ["the language of the business", undefined, "(en)", "it is in English"],
    ["the language of the case", "pt-BR", "(pt-BR)", "it is in Portuguese"],
  ])("judge the tone in %s", (_, language, jevText, llmText) => {
    expect(buildQuestions(store.knowledge, language).tone_language).toContain(jevText);
    expect(buildJudgePrompt({ ...judgeRequest, language }, store.knowledge)).toContain(llmText);
  });

  it("do not reject English when the reply must be in English", () => {
    expect(buildQuestions(store.knowledge).tone_language).not.toContain("A text in English");
    expect(buildQuestions(solar.knowledge).tone_language).toContain("A text in English or in any other language answers no.");
  });

  it("expect Portuguese in the Portuguese cases of the store", () => {
    expect(STORE_CASES.filter(({ language }) => language === "pt-BR").map(({ id }) => id)).toEqual([113, 114]);
  });

  it("allow a list of the store fields, but not a long block that names an item", () => {
    expect(scoreFormat("Please send me:\n*Order number:*\n*Item:*\n*Reason:*", {}).pass).toBe(true);
    expect(scoreFormat("Hello.\nYou can return the item.\nThe reason does not matter.", {}).pass).toBe(false);
  });
});
