import { business, ruleNames, workflows } from "./business";
import { CASES } from "./cases";
import type { EvalCase } from "./eval-case";
import type { Knowledge } from "./judge";
import * as store from "./store/business";
import { STORE_CASES } from "./store/cases";

export type EvalSuite = { dataset: string; knowledge: Knowledge; cases: EvalCase[] };

export const SUITE_NAMES = ["solar", "store"] as const;

export const SUITES: Record<(typeof SUITE_NAMES)[number], EvalSuite> = {
  solar: {
    dataset: "whatsapp-ai-assistant",
    knowledge: { business, workflows, ruleNames },
    cases: CASES,
  },
  store: {
    dataset: "whatsapp-ai-assistant-store",
    knowledge: { business: store.business, workflows: store.workflows, ruleNames: store.ruleNames },
    cases: STORE_CASES,
  },
};
