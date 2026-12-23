import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseResults } from "../evals/results-csv";
import { updateResultsPage } from "../evals/results-page";

const RESULTS_DIR = "evals/results";
const PAGE = "docs/explanations/evals.html";

function findNewestFile() {
  const files = readdirSync(RESULTS_DIR)
    .filter((name) => name.endsWith(".csv"))
    .flatMap((name) => {
      const file = `${RESULTS_DIR}/${name}`;
      try {
        return [{ file, startedAt: parseResults(readFileSync(file, "utf8"))[0]?.experiment_started_at ?? "" }];
      } catch (error) {
        console.log(`Skipped ${file}: ${(error as Error).message}`);
        return [];
      }
    })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (!files[0]) throw new Error(`${RESULTS_DIR} has no CSV file with the current columns. Run "bun run eval:export" first.`);
  return files[0].file;
}

const file = process.argv[2] ?? findNewestFile();
const rows = parseResults(readFileSync(file, "utf8"));
console.log(`Read ${rows.length} rows from ${file}`);

writeFileSync(PAGE, updateResultsPage(readFileSync(PAGE, "utf8"), rows));
console.log(`Updated the results in ${PAGE}`);
