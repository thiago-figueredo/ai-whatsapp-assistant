import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { business, workflows } from "../evals/business";
import { CASES } from "../evals/cases";
import { JUDGE_EXAMPLES } from "../evals/judge-examples";

const seed = readFileSync("db/seed.example.sql", "utf8").replaceAll('\\"', '"');

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

describe("eval cases", () => {
  it("hold the 6 critical and 10 normal cases of the spec", () => {
    expect(CASES.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(CASES.filter((c) => c.level === "critical").map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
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
      ...workflows.flatMap((w) => [w.slug, w.whenToUse, ...w.intakeFields.map((f) => f.label)]),
    ];
    for (const text of texts) expect(oneLine(seed)).toContain(oneLine(text));
  });

  it("send the messages of the seed file line by line", () => {
    const unescaped = seed.replaceAll("\\n", "\n");
    for (const { welcomeMessage, completionMessage } of workflows) {
      expect(unescaped).toContain(`'${welcomeMessage}'`);
      expect(unescaped).toContain(`'${completionMessage}'`);
    }
  });

  it("require the welcome message when a first message starts a quote with no data", () => {
    const required = CASES.filter((c) => c.requiredReply !== undefined);
    expect(required.map((c) => c.id)).toEqual([1, 13]);
    for (const c of required) expect(c.requiredReply).toBe(workflows[0]!.welcomeMessage);
  });

  it("have about 10 judge examples with good and bad verdicts", () => {
    expect(JUDGE_EXAMPLES.length).toBeGreaterThanOrEqual(10);
    for (const key of ["facts", "tone"] as const) {
      expect(new Set(JUDGE_EXAMPLES.map((e) => e.expected[key]))).toEqual(new Set([true, false]));
    }
  });

  it("expect no consumption from a number without a unit", () => {
    expect(CASES.find((c) => c.id === 16)!.data).toEqual({ name: "thiago", city: "imperatriz" });
  });
});
