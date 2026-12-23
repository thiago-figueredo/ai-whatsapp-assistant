import { mkdirSync, writeFileSync } from "node:fs";
import { Client } from "langsmith";
import { evalEnv } from "../evals/env";
import { readExperiment } from "../evals/read-experiment";
import { stringifyResults } from "../evals/results-csv";
import { toResultRows } from "../evals/results-rows";
import { SUITES } from "../evals/suites";

const RESULTS_DIR = "evals/results";

if (!process.env.LANGSMITH_API_KEY) throw new Error("Set LANGSMITH_API_KEY");

const args = process.argv.slice(2);
const allowLostRuns = args.includes("--allow-lost-runs");
const experimentName = args.find((arg) => !arg.startsWith("--"));
const { experiment, runs, feedback } = await readExperiment(new Client(), SUITES[evalEnv.EVAL_BUSINESS].dataset, experimentName);
const rows = toResultRows(experiment, runs, feedback, { allowLostRuns });

for (const row of rows) {
  if (!row.run_passed) console.warn(`No result for run ${row.run} of case ${row.case_id}: LangSmith did not record it`);
}

const file = `${RESULTS_DIR}/${experiment.startedAt.slice(0, 10)}-${experiment.name}.csv`;
mkdirSync(RESULTS_DIR, { recursive: true });
writeFileSync(file, stringifyResults(rows));
console.log(`Wrote ${rows.length} rows to ${file}`);
