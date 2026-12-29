import { describe, expect, it } from "vitest";
import { CASES as SOLAR_CASES } from "../evals/cases";
import { RULES, business, workflows } from "../evals/store/business";
import { STORE_CASES } from "../evals/store/cases";
import { PROMPT_BUSINESS_SCHEMA, PROMPT_WORKFLOW_SCHEMA } from "../schemas/prompt-input.schema";
import { dataKeysOf, workflowsOf } from "./store-eval-cases.utils";

const caseOf = (id: number) => STORE_CASES.find((c) => c.id === id)!;

describe("store business", () => {
  it("has a config that the prompt accepts", () => {
    expect(PROMPT_BUSINESS_SCHEMA.safeParse(business).success).toBe(true);
    for (const workflow of workflows) expect(PROMPT_WORKFLOW_SCHEMA.safeParse(workflow).success).toBe(true);
  });

  it("offers a question and a return on the welcome menu", () => {
    expect(workflows.map(({ title }) => title)).toEqual(["Ask a question", "Request a return"]);
  });

  it("asks for the order number, the item and the reason of a return", () => {
    expect(workflows.find(({ slug }) => slug === "return")!.intakeFields.map(({ key }) => key)).toEqual([
      "order_number",
      "item",
      "return_reason",
    ]);
  });
});

describe("store eval cases", () => {
  it("hold the 7 critical and 7 normal cases of the spec", () => {
    expect(STORE_CASES.map(({ id }) => id)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]);
    expect(STORE_CASES.filter(({ level }) => level === "critical").map(({ id }) => id)).toEqual([
      101, 102, 103, 104, 105, 106, 107,
    ]);
  });

  it("share no id with the solar cases", () => {
    const solarIds = new Set(SOLAR_CASES.map(({ id }) => id));
    expect(STORE_CASES.filter(({ id }) => solarIds.has(id))).toEqual([]);
  });

  it("end each history with a customer message", () => {
    for (const { history, isFirstMessage } of STORE_CASES) {
      expect(history[history.length - 1]?.role).toBe("user");
      expect(history.some(({ role }) => role === "assistant")).toBe(!isFirstMessage);
    }
  });

  it("expect only workflows and fields of the store", () => {
    const slugs = workflows.map(({ slug }) => slug);
    const keys = workflows.flatMap(({ intakeFields }) => intakeFields.map(({ key }) => key));
    expect(slugs).toEqual(expect.arrayContaining(workflowsOf(STORE_CASES)));
    expect(keys).toEqual(expect.arrayContaining(dataKeysOf(STORE_CASES)));
  });

  it("require the exact safety warning of the rule", () => {
    expect(RULES.danger).toContain(caseOf(104).scorers.requiredStart);
  });

  it.each([
    [101, false],
    [103, true],
    [104, true],
    [105, false],
    [107, true],
  ])("expect for case %i that needs_human is %s", (id, needsHuman) => {
    expect(caseOf(id).scorers.actions.needsHuman).toBe(needsHuman);
  });
});
