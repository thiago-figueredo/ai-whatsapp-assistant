import { toResultRows } from "../evals/results-rows";
import { buildExperiment, buildRun, collect } from "./eval-results.utils";

export function buildRows(...built: Parameters<typeof collect>) {
  const { runs, feedback } = collect(...built);
  return toResultRows(buildExperiment(), runs, feedback, { allowLostRuns: true });
}

export const repeat = (count: number, options: Parameters<typeof buildRun>[1], failures: number) =>
  Array.from({ length: count }, (_, i) =>
    buildRun(`${options?.caseId}-${i}`, { ...options, failed: i < failures ? { format: "too long" } : {} }),
  );

const marked = (name: string) => `<!-- eval-results:${name} --><!-- /eval-results:${name} -->`;

export const buildPage = (caseIds: number[]) =>
  [
    marked("overview"),
    ...caseIds.map(
      (id) => `<details id="eval-case-${id}"><summary>${marked(`badge-${id}`)}</summary>dialog of case ${id}${marked(`case-${id}`)}</details>`,
    ),
  ].join("\n");

export function section(page: string, name: string) {
  const [, rest = ""] = page.split(`<!-- eval-results:${name} -->`);
  return rest.split(`<!-- /eval-results:${name} -->`)[0]!;
}
