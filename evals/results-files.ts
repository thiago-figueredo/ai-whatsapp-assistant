import type { BusinessName } from "./names";
import type { ResultRow } from "./results-rows";

export type ResultsFile = { file: string; rows: ResultRow[] };

const startedAt = ({ rows }: ResultsFile) => rows[0]?.experiment_started_at ?? "";

export const newestResultsOf = (business: BusinessName, files: ResultsFile[]) =>
  files
    .filter(({ rows }) => rows[0]?.business === business)
    .sort((a, b) => startedAt(b).localeCompare(startedAt(a)))[0];
