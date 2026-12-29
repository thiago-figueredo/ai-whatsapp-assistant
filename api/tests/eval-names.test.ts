import { describe, expect, it } from "vitest";
import { experimentName, resultsFileName } from "../evals/names";
import { newestResultsOf } from "../evals/results-files";
import { buildResultsFile } from "./eval-names.utils";

const startedAt = new Date("2026-12-29T17:32:05.123Z");

describe("experiment name", () => {
  it("says the business, the start in UTC, the runs of each case and the first model", () => {
    const name = experimentName({ business: "store", startedAt, runs: 5, model: "nvidia/nemotron-3-ultra-550b-a55b:free" });
    expect(name).toBe("store-2026-12-29-173205-5x-nemotron-3-ultra-550b-a55b");
  });

  it("is different for two runs that start in different seconds", () => {
    const options = { business: "store", runs: 1, model: "maker/model" } as const;
    const later = new Date(startedAt.getTime() + 1000);
    expect(experimentName({ ...options, startedAt })).not.toBe(experimentName({ ...options, startedAt: later }));
  });
});

describe("results file name", () => {
  it.each([
    ["store-2026-12-29-173205-5x-model", "store-2026-12-29-173205-5x-model.csv"],
    ["diligent-watch-71", "store-2026-12-29-diligent-watch-71.csv"],
  ])("starts with the business for the experiment %s", (name, file) => {
    expect(resultsFileName({ name, business: "store", startedAt: startedAt.toISOString() })).toBe(file);
  });
});

describe("newest results of a business", () => {
  const solar = buildResultsFile("solar.csv", "solar", "2026-12-20T10:00:00.000Z");
  const newerSolar = buildResultsFile("newer-solar.csv", "solar", "2026-12-21T10:00:00.000Z");
  const store = buildResultsFile("store.csv", "store", "2026-12-29T10:00:00.000Z");

  it("skips a newer file of another business", () => {
    expect(newestResultsOf("solar", [solar, store, newerSolar])).toBe(newerSolar);
  });

  it("gives nothing when the business has no file", () => {
    expect(newestResultsOf("solar", [store])).toBeUndefined();
  });
});
