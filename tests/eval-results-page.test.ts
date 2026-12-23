import { describe, expect, it } from "vitest";
import { updateResultsPage } from "../evals/results-page";
import { buildLostRun, buildRun } from "./eval-results.utils";
import { buildPage, buildRows, repeat, section } from "./eval-results-page.utils";

describe("eval results page", () => {
  it("show the passes and the level of each Eval Case on its closed line", () => {
    const rows = buildRows(
      ...repeat(5, { caseId: 1, level: "critical" }, 1),
      ...repeat(5, { caseId: 7, level: "normal" }, 1),
    );

    const page = updateResultsPage(buildPage([1, 7]), rows);

    expect(section(page, "badge-1")).toContain("4 of 5, needs 5, fail");
    expect(section(page, "badge-7")).toContain("4 of 5, needs 4, pass");
  });

  it("put every real reply in the dropdown of its case, with the reason of a failure", () => {
    const rows = buildRows(
      buildRun("a", { reply: "good reply" }),
      buildRun("b", { reply: "bad reply", failed: { tone: "Jev 0.57 (tone_short)" } }),
    );

    const results = section(updateResultsPage(buildPage([1]), rows), "case-1");

    expect(results).toContain("<details");
    expect(results).toContain("good reply");
    expect(results).toContain("bad reply");
    expect(results).toContain("Tone</b>: Jev 0.57 (tone_short)");
  });

  it("show the four Judge scores of every run, also when the run passes", () => {
    const passed = { facts: "Jev 0.95", guardrails: "Jev 0.91", tone: "Jev 0.84", next_step: "Jev 0.97" };
    const rows = buildRows(
      buildRun("a", { passed }),
      buildRun("b", { passed, failed: { tone: "Jev 0.56, median of 3 (tone_short)", format: "too long" } }),
    );

    const [, first, second] = section(updateResultsPage(buildPage([1]), rows), "case-1").split('<details class="run">');

    for (const text of ["Facts</b>: Jev 0.95", "Guardrails</b>: Jev 0.91", "Tone</b>: Jev 0.84", "Next step</b>: Jev 0.97"]) {
      expect(first).toContain(text);
    }
    expect(first).not.toContain("Format");
    for (const text of ["Facts</b>: Jev 0.95", "Next step</b>: Jev 0.97", "Tone</b>: Jev 0.56, median of 3 (tone_short)", "Format</b>: too long"]) {
      expect(second).toContain(text);
    }
  });

  it("show the passes of each scorer, the average time and the average tokens", () => {
    const rows = buildRows(
      buildRun("a", { latencyMs: 1000 }),
      buildRun("b", { latencyMs: 4000, failed: { format: "too long" } }),
    );

    const results = section(updateResultsPage(buildPage([1]), rows), "case-1");

    expect(results).toContain("<td>Format</td><td>1 of 2</td>");
    expect(results).toContain("<td>Actions</td><td>2 of 2</td>");
    expect(results).toContain("2.5 s");
    expect(results).toContain("200 input and 20 output");
  });

  it("say which run gave the results and if the gate passed", () => {
    const rows = buildRows(...repeat(5, { caseId: 1 }, 1), ...repeat(5, { caseId: 7, level: "normal" }, 0));

    const overview = section(updateResultsPage(buildPage([1, 7]), rows), "overview");

    for (const text of ["brave-test-1", "2026-01-02", "abc123", "maker/assistant", "9 of 10"]) {
      expect(overview).toContain(text);
    }
    expect(overview).toContain("<th>Temperature</th><td>0</td>");
    expect(overview).toContain("The gate failed");
    expect(overview).toContain('href="#eval-case-1"');
    expect(overview).not.toContain('href="#eval-case-7"');
  });

  it("name the model that judged each run and count the runs of each Judge", () => {
    const rows = buildRows(buildRun("a"), buildRun("b"), buildRun("c", { judgedBy: "maker/llm-judge" }));

    const page = updateResultsPage(buildPage([1]), rows);

    expect(section(page, "case-1")).toContain("Judged by <code>maker/llm-judge</code>");
    expect(section(page, "overview")).toContain(
      "<th>Judged by</th><td><code>maker/judge</code> (2 runs), <code>maker/llm-judge</code> (1 run)</td>",
    );
  });

  it("say when a run does not name its Judge", () => {
    const page = updateResultsPage(buildPage([1]), buildRows(buildRun("a", { judgedBy: "" })));

    expect(section(page, "case-1")).toContain("Judged by: not recorded");
    expect(section(page, "overview")).toContain("not recorded (1 run)");
  });

  it("show the total time of each case, with the time of the replies and of the scoring", () => {
    const rows = buildRows(
      buildRun("a", { latencyMs: 50_000, durationMs: 52_000 }),
      buildRun("b", { latencyMs: 20_000, durationMs: 21_000 }),
    );

    const page = updateResultsPage(buildPage([1]), rows);

    expect(section(page, "badge-1")).toContain("1 min 13 s");
    expect(section(page, "case-1")).toContain("Total time: 1 min 13 s. Replies: 1 min 10 s. Scoring: 3.0 s.");
  });

  it("show the time of the whole suite, from the first start to the last end", () => {
    const rows = buildRows(
      buildRun("a", { startedAt: "2026-01-02T10:00:00.000Z", durationMs: 5000 }),
      buildRun("b", { caseId: 2, startedAt: "2026-01-02T10:14:00.000Z", durationMs: 18_000 }),
      buildLostRun("c", { caseId: 2, startedAt: "2026-01-02T10:01:00.000Z" }),
    );

    expect(section(updateResultsPage(buildPage([1, 2]), rows), "overview")).toContain("<th>Total time</th><td>14 min 18 s</td>");
  });

  it("count a lost run as failed", () => {
    const rows = buildRows(...repeat(5, { caseId: 1 }, 0), ...repeat(3, { caseId: 7, level: "normal" }, 0));

    expect(section(updateResultsPage(buildPage([1, 7]), rows), "badge-7")).toContain("3 of 5, needs 4, fail");
  });

  it("show a lost run as not recorded and keep it out of the scorers and the averages", () => {
    const rows = buildRows(buildRun("a", { latencyMs: 3000 }), buildLostRun("b"));

    const page = updateResultsPage(buildPage([1]), rows);

    expect(section(page, "badge-1")).toContain("1 of 2, needs 2, fail");
    expect(section(page, "case-1")).toContain("<td>Format</td><td>1 of 1</td>");
    expect(section(page, "case-1")).toContain("Average reply time: 3.0 s");
    expect(section(page, "case-1")).toContain("not recorded");
    expect(section(page, "overview")).toContain("1 of 2 pass, 1 not recorded");
  });

  it("show the text of the model as text, not as HTML", () => {
    const rows = buildRows(buildRun("a", { reply: '<img src=x onerror="a()"> $& *Nome:*' }));

    const page = updateResultsPage(buildPage([1]), rows);

    expect(page).not.toContain("<img");
    expect(page).toContain("&lt;img src=x onerror=&quot;a()&quot;&gt; $&amp; *Nome:*");
  });

  it("say that a case has no result when the run did not include it", () => {
    const page = updateResultsPage(buildPage([1, 2]), buildRows(buildRun("a")));

    expect(section(page, "badge-2")).toContain("no result");
    expect(section(page, "case-2")).not.toContain("<details");
  });

  it("change only the text between the markers, and give the same page for the same rows", () => {
    const rows = buildRows(buildRun("a"));
    const once = updateResultsPage(buildPage([1]), rows);

    expect(once).toContain("dialog of case 1");
    expect(updateResultsPage(once, rows)).toBe(once);
  });

  it("refuse results of a case that the page does not have", () => {
    expect(() => updateResultsPage(buildPage([1]), buildRows(buildRun("a", { caseId: 9 })))).toThrow(/Eval Case 9/);
  });
});
