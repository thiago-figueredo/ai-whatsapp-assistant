import { describe, expect, it } from "vitest";
import { parseResults, stringifyResults } from "../evals/results-csv";
import { RESULT_COLUMNS, toResultRows } from "../evals/results-rows";
import { buildExperiment, buildRun, collect } from "./eval-results.utils";

const rowsWithReply = (reply: string) => {
  const { runs, feedback } = collect(buildRun("a", { reply }), buildRun("b", { caseId: 2 }));
  return toResultRows(buildExperiment(), runs, feedback);
};

describe("eval results csv", () => {
  it("start with the column names and give one record for each run", () => {
    const csv = stringifyResults(rowsWithReply("Oi"));

    expect(csv.split("\n")).toHaveLength(4);
    expect(csv.split("\n")[0]).toBe(RESULT_COLUMNS.join(","));
  });

  it.each(['Olá, "Maria"', "line 1\n\nline 2", "⚠️ *Não mexa*", "a\r\nb", ""])(
    "give back the same rows for the reply %j",
    (reply) => {
      const rows = rowsWithReply(reply);
      expect(parseResults(stringifyResults(rows))).toEqual(rows);
    },
  );

  it("refuse a file without the expected columns", () => {
    expect(() => parseResults("case_id,reply\n1,Oi\n")).toThrow(/columns/);
  });
});
