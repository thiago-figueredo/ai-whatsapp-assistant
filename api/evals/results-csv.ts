import { RESULT_COLUMNS, type ResultRow } from "./results-rows";

const quote = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);

export const stringifyResults = (rows: ResultRow[]) =>
  [RESULT_COLUMNS, ...rows.map((row) => RESULT_COLUMNS.map((column) => row[column]))]
    .map((record) => `${record.map(quote).join(",")}\n`)
    .join("");

function parseRecords(csv: string) {
  const records: string[][] = [];
  let record: string[] = [];

  for (const [, quoted, plain, end] of csv.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n)/g)) {
    record.push(quoted?.replaceAll('""', '"') ?? plain ?? "");
    if (end === ",") continue;
    records.push(record);
    record = [];
  }

  return records;
}

export function parseResults(csv: string): ResultRow[] {
  const [header, ...records] = parseRecords(csv);
  if (header?.join() !== RESULT_COLUMNS.join()) {
    throw new Error("The CSV file does not have the expected columns. It is from an older version. Export the experiment again.");
  }
  return records.map(
    (record) => Object.fromEntries(RESULT_COLUMNS.map((column, i) => [column, record[i] ?? ""])) as ResultRow,
  );
}
