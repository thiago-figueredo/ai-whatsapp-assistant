import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseResults } from "../evals/results-csv";
import { newestResultsOf, type ResultsFile } from "../evals/results-files";
import { updateResultsPage } from "../evals/results-page";

const RESULTS_DIR = "evals/results";
const PAGE = "../docs/explanations/evals.html";
const PAGE_BUSINESS = "solar";

const readResults = (file: string): ResultsFile => ({ file, rows: parseResults(readFileSync(file, "utf8")) });

function readAllResults() {
  return readdirSync(RESULTS_DIR)
    .filter((name) => name.endsWith(".csv"))
    .flatMap((name) => {
      const file = `${RESULTS_DIR}/${name}`;
      try {
        return [readResults(file)];
      } catch (error) {
        console.log(`Skipped ${file}: ${(error as Error).message}`);
        return [];
      }
    });
}

const chosen = process.argv[2];
const results = newestResultsOf(PAGE_BUSINESS, chosen ? [readResults(chosen)] : readAllResults());
if (!results) {
  throw new Error(`${PAGE} shows the ${PAGE_BUSINESS} business. ${chosen ?? RESULTS_DIR} has no results of it. Run "bun run eval:export" first.`);
}
const { file, rows } = results;
console.log(`Read ${rows.length} rows of the ${PAGE_BUSINESS} business from ${file}`);

writeFileSync(PAGE, updateResultsPage(readFileSync(PAGE, "utf8"), rows));
console.log(`Updated the results in ${PAGE}`);
