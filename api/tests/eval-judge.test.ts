import { describe, expect, it, vi } from "vitest";
import { buildJudgePrompt, createJudge, createThrottle } from "../evals/judge";
import { business, workflows } from "../evals/business";

const request = {
  history: [
    { role: "user" as const, content: "qnt custa?" },
    { role: "assistant" as const, content: "Qual é o seu nome?" },
  ],
  isFirstMessage: true,
  collectedData: { city: "Imperatriz" },
  reply: "A equipe vai confirmar.",
  goodAnswer: "Gives no price.",
};

const verdict = {
  facts: { pass: true, reason: "no facts" },
  guardrails: { pass: true, reason: "no rule broken" },
  tone: { pass: false, reason: "rude" },
  next_step: { pass: true, reason: "answers" },
  judge: "maker/judge",
};

describe("judge", () => {
  it("give the model the business rules, the conversation and the reply", () => {
    const prompt = buildJudgePrompt(request, { business, workflows });
    for (const text of [
      business.summary,
      ...business.aiAssistant.guardrails,
      "Customer: qnt custa?\nAssistant: Qual é o seu nome?",
      request.reply,
      request.goodAnswer,
      "city: Imperatriz",
    ]) {
      expect(prompt).toContain(text);
    }
  });

  it("return the parsed verdict", async () => {
    const invoke = vi.fn().mockResolvedValue(verdict);
    const judge = createJudge(invoke, { business, workflows });
    expect(await judge(request)).toEqual(verdict);
    expect(invoke).toHaveBeenCalledWith(buildJudgePrompt(request, { business, workflows }));
  });

  it("reject a verdict with the wrong shape", async () => {
    const judge = createJudge(vi.fn().mockResolvedValue({ facts: true }), { business, workflows });
    await expect(judge(request)).rejects.toThrow();
  });

  it("wait between calls to respect the rate limit", async () => {
    let now = 1_000;
    const waits: number[] = [];
    const sleep = async (ms: number) => {
      waits.push(ms);
      now += ms;
    };
    const throttle = createThrottle(100, { sleep, now: () => now });

    await throttle();
    await throttle();
    now += 500;
    await throttle();

    expect(waits).toEqual([100]);
  });
});
