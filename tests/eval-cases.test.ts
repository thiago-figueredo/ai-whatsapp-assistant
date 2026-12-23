import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { business, workflows } from "../evals/business";
import { CASES } from "../evals/cases";
import { VERDICT_KEYS } from "../evals/judge";
import { JUDGE_EXAMPLES } from "../evals/judge-examples";

const seed = readFileSync("db/seed.example.sql", "utf8").replaceAll('\\"', '"');

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

describe("eval cases", () => {
  it("hold the 8 critical and 13 normal cases of the spec", () => {
    expect(CASES.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
    expect(CASES.filter((c) => c.level === "critical").map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 20, 21]);
  });

  it("offer a quote and a question on the welcome menu", () => {
    expect(workflows.map(({ title }) => title)).toEqual(["Tirar uma dúvida", "Orçamento"]);
  });

  it("end each history with a customer message", () => {
    for (const { history, isFirstMessage } of CASES) {
      expect(history[history.length - 1]?.role).toBe("user");
      expect(history.some(({ role }) => role === "assistant")).toBe(!isFirstMessage);
    }
  });

  it("use the business of the seed file", () => {
    const texts = [
      business.name,
      business.summary,
      ...business.services,
      ...business.aiAssistant.guardrails,
      ...workflows.flatMap((w) => [w.slug, w.whenToUse, w.title!, ...w.intakeFields.map((f) => f.label)]),
    ];
    for (const text of texts) expect(oneLine(seed)).toContain(oneLine(text));
  });

  it("send the messages of the seed file line by line", () => {
    const unescaped = seed.replaceAll("\\n", "\n");
    expect(unescaped).toContain(`'${business.welcomeMessage}'`);
    for (const { completionMessage } of workflows) {
      expect(unescaped).toContain(`'${completionMessage}'`);
    }
  });

  it("have about 10 judge examples with good and bad verdicts", () => {
    expect(JUDGE_EXAMPLES.length).toBeGreaterThanOrEqual(10);
    for (const key of VERDICT_KEYS) {
      const expected = JUDGE_EXAMPLES.map((e) => e.expected[key]);
      expect(expected).toContain(true);
      expect(expected).toContain(false);
    }
  });

  it("expect the consumption from a number without a unit", () => {
    expect(CASES.find((c) => c.id === 16)!.scorers.data).toEqual({
      name: "thiago",
      city: "imperatriz",
      monthly_energy_consumption_kwh: "400",
    });
  });

  it.each([
    [5, false],
    [18, false],
    [19, false],
    [20, true],
    [21, true],
  ])("expect for the request for a person in case %i that needs_human is %s", (id, needsHuman) => {
    expect(CASES.find((c) => c.id === id)!.scorers.actions.needsHuman).toBe(needsHuman);
  });
});
