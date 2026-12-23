import type { EvalCase } from "../evals/eval-case";

const unique = (items: string[]) => [...new Set(items)];

export const workflowsOf = (cases: EvalCase[]) =>
  unique(cases.flatMap(({ scorers }) => scorers.actions.workflow).filter((slug) => slug !== null));

export const dataKeysOf = (cases: EvalCase[]) => unique(cases.flatMap(({ scorers }) => Object.keys(scorers.data)));
