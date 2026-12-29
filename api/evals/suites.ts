import { business, ruleNames, workflows } from "./business";
import { CASES } from "./cases";
import type { EvalCase } from "./eval-case";
import type { Knowledge } from "./judge";
import type { BusinessName } from "./names";
import * as store from "./store/business";
import { STORE_CASES } from "./store/cases";

export type EvalSuite = { dataset: string; knowledge: Knowledge; cases: EvalCase[] };

export const SUITES: Record<BusinessName, EvalSuite> = {
  solar: {
    dataset: "Evals: solar business",
    knowledge: { business, workflows, ruleNames },
    cases: CASES,
  },
  store: {
    dataset: "Evals: demo store",
    knowledge: { business: store.business, workflows: store.workflows, ruleNames: store.ruleNames },
    cases: STORE_CASES,
  },
};
