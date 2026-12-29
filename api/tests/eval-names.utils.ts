import { buildExperiment, buildRun, collect } from "./eval-results.utils";
import { toResultRows } from "../evals/results-rows";
import type { BusinessName } from "../evals/names";

export function buildResultsFile(file: string, business: BusinessName, startedAt: string) {
  const { runs, feedback } = collect(buildRun("a"));
  return { file, rows: toResultRows(buildExperiment({ business, startedAt }), runs, feedback) };
}
