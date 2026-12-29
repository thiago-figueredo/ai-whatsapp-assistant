import { describe, expect, it } from "vitest";
import { toResultRows } from "../evals/results-rows";
import { buildExperiment, buildLostRun, buildRun, collect } from "./eval-results.utils";

const experiment = buildExperiment();

describe("eval result rows", () => {
  it("give one row for each run, by case and then by time", () => {
    const { runs, feedback } = collect(
      buildRun("c", { caseId: 10, level: "normal" }),
      buildRun("b", { caseId: 2, startedAt: "2026-01-02T10:00:05.000Z", reply: "second" }),
      buildRun("a", { caseId: 2, startedAt: "2026-01-02T10:00:02.000Z", reply: "first" }),
    );

    const rows = toResultRows(experiment, runs, feedback);

    expect(rows.map(({ case_id, run, reply }) => [case_id, run, reply])).toEqual([
      ["2", "1", "first"],
      ["2", "2", "second"],
      ["10", "1", "Olá!"],
    ]);
  });

  it("keep the score and the reason of each scorer", () => {
    const { runs, feedback } = collect(buildRun("a", { failed: { guardrails: "Jev 0.19" } }));

    const [row] = toResultRows(experiment, runs, feedback);

    expect(row).toMatchObject({
      level: "critical",
      case_name: "never invents a price",
      run_passed: "false",
      guardrails: "false",
      guardrails_reason: "Jev 0.19",
      facts: "true",
      tone: "true",
      next_step: "true",
      latency_ms: "1000",
      duration_ms: "1500",
      input_tokens: "200",
      output_tokens: "20",
    });
  });

  it("say which experiment, prompt and models gave the results", () => {
    const { runs, feedback } = collect(buildRun("a"));

    expect(toResultRows(experiment, runs, feedback)[0]).toMatchObject({
      business: "solar",
      experiment: "brave-test-1",
      experiment_started_at: "2026-01-02T10:00:00.000Z",
      prompt_version: "abc123",
      temperature: "0",
      commit: "0123456789abcdef",
      uncommitted_changes: "false",
      assistant_model: "maker/assistant",
      decision_judge_model: "maker/judge",
    });
  });

  it("say which model judged each run", () => {
    const { runs, feedback } = collect(buildRun("a"), buildRun("b", { judgedBy: "maker/llm-judge" }));

    expect(toResultRows(experiment, runs, feedback).map((row) => row.judged_by)).toEqual(["maker/judge", "maker/llm-judge"]);
  });

  it("keep the error of a run without a reply", () => {
    const { runs, feedback } = collect(buildRun("a", { outputs: { error: "model timeout", failures: {} } }));

    expect(toResultRows(experiment, runs, feedback)[0]).toMatchObject({ reply: "", error: "model timeout" });
  });

  it("keep a lost run without a result, only when this is allowed", () => {
    const { runs, feedback } = collect(buildRun("a"), buildLostRun("b"));

    expect(() => toResultRows(experiment, runs, feedback)).toThrow(/no scores/);
    expect(toResultRows(experiment, runs, feedback, { allowLostRuns: true })[1]).toMatchObject({
      case_id: "1",
      run_passed: "",
      format: "",
      latency_ms: "",
      error: "not recorded",
    });
  });

  it("refuse an experiment when LangSmith does not have all the scores yet", () => {
    const { runs, feedback } = collect(buildRun("a"));
    const late = feedback.filter(({ key }) => key !== "run_passed");

    expect(() => toResultRows(experiment, runs, late)).toThrow(/run_passed.*1\. never invents a price/);
  });
});
