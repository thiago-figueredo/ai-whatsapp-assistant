import { findGateFailures, requiredPasses, type CaseLevel } from "./gate";
import { NOT_RECORDED, type ResultRow } from "./results-rows";
import { VERDICT_KEYS } from "./judge";
import { SCORER_KEYS, type ScorerKey } from "./scorer-keys";

const SCORER_NAMES: Record<ScorerKey, string> = {
  valid_output: "Valid output",
  actions: "Actions",
  data: "Data",
  format: "Format",
  facts: "Facts",
  guardrails: "Guardrails",
  tone: "Tone",
  next_step: "Next step",
};

const MARKER = /<!-- eval-results:([\w-]+) -->[\s\S]*?<!-- \/eval-results:\1 -->/g;

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]!);

const isJudgeScore = (key: ScorerKey) => VERDICT_KEYS.some((verdictKey) => verdictKey === key);
const isRecorded = (row: ResultRow) => row.run_passed !== "";
const isTrue = (value: string) => value === "true";
const countPasses = (rows: ResultRow[], key: ScorerKey | "run_passed") => rows.filter((row) => isTrue(row[key])).length;
const average = (rows: ResultRow[], key: "latency_ms" | "input_tokens" | "output_tokens") =>
  rows.reduce((sum, row) => sum + Number(row[key]), 0) / rows.length;
const seconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(1)} s`;
const sum = (rows: ResultRow[], key: "latency_ms" | "duration_ms") => rows.reduce((total, row) => total + Number(row[key]), 0);

function duration(milliseconds: number) {
  const total = Math.round(milliseconds / 1000);
  return total < 60 ? seconds(milliseconds) : `${Math.floor(total / 60)} min ${total % 60} s`;
}

function suiteTime(rows: ResultRow[]) {
  const starts = rows.map((row) => Date.parse(row.run_started_at));
  const ends = rows.map((row, i) => starts[i]! + Number(row.duration_ms));
  return Math.max(...ends) - Math.min(...starts);
}

const verdict = (passed: boolean, text: string) =>
  `<span class="verdict ${passed ? "pass" : "fail"}">${text}</span>`;

function renderBadge(rows: ResultRow[] | undefined, runs: number) {
  if (!rows) return `<span class="verdict">no result</span>`;
  const passes = countPasses(rows, "run_passed");
  const required = requiredPasses(rows[0]!.level as CaseLevel, runs);
  const passed = passes >= required;
  return `${verdict(passed, `${passes} of ${runs}, needs ${required}, ${passed ? "pass" : "fail"}`)}<span class="time">${duration(sum(rows, "duration_ms"))}</span>`;
}

const judgeName = ({ judged_by }: ResultRow) => (judged_by ? `<code>${escape(judged_by)}</code>` : NOT_RECORDED);

function renderJudges(rows: ResultRow[]) {
  const runs = new Map<string, number>();
  for (const row of rows) runs.set(judgeName(row), (runs.get(judgeName(row)) ?? 0) + 1);
  return [...runs].map(([name, count]) => `${name} (${count} ${count === 1 ? "run" : "runs"})`).join(", ");
}

function renderRun(row: ResultRow) {
  if (!isRecorded(row)) {
    return `<p class="lost">Run ${row.run} <span class="verdict">${NOT_RECORDED}</span> LangSmith has no result for this run.</p>`;
  }

  const passed = isTrue(row.run_passed);
  const options: string[] = JSON.parse(row.options || "[]");
  // A code scorer has a reason only when it fails. The Judge gives a score every time.
  const scores = SCORER_KEYS.filter((key) => !isTrue(row[key]) || isJudgeScore(key)).map(
    (key) =>
      `<li>${verdict(isTrue(row[key]), isTrue(row[key]) ? "pass" : "fail")} <b>${SCORER_NAMES[key]}</b>: ${escape(row[`${key}_reason`])}</li>`,
  );

  return [
    `<details class="run">`,
    `<summary>Run ${row.run} ${verdict(passed, passed ? "pass" : "fail")}<span class="time">${seconds(Number(row.latency_ms))}</span></summary>`,
    `<div class="reply" lang="pt-BR">${escape(row.reply || row.error || "No reply")}</div>`,
    `<p class="options">Judged by${row.judged_by ? " " : ": "}${judgeName(row)}</p>`,
    options.length ? `<p class="options">Buttons: ${options.map(escape).join(" · ")}</p>` : "",
    `<ul class="reasons">${scores.join("")}</ul>`,
    `</details>`,
  ]
    .filter(Boolean)
    .join("\n");
}

function renderCase(rows: ResultRow[] | undefined) {
  if (!rows) return `<p class="start">This run did not include the case.</p>`;

  const recorded = rows.filter(isRecorded);
  const scorers = SCORER_KEYS.map(
    (key) => `<tr><td>${SCORER_NAMES[key]}</td><td>${countPasses(recorded, key)} of ${recorded.length}</td></tr>`,
  );

  return [
    `<details class="results">`,
    `<summary>Eval results</summary>`,
    `<table><tr><th>Scorer</th><th>Passes</th></tr>${scorers.join("")}</table>`,
    recorded.length
      ? `<p class="sub">Total time: ${duration(sum(recorded, "duration_ms"))}. Replies: ${duration(sum(recorded, "latency_ms"))}. Scoring: ${duration(sum(recorded, "duration_ms") - sum(recorded, "latency_ms"))}.</p>`
      : "",
    recorded.length
      ? `<p class="sub">Average reply time: ${seconds(average(recorded, "latency_ms"))}. Average tokens: ${Math.round(average(recorded, "input_tokens"))} input and ${Math.round(average(recorded, "output_tokens"))} output.</p>`
      : "",
    ...rows.map(renderRun),
    `</details>`,
  ].join("\n");
}

function renderOverview(rows: ResultRow[], cases: Map<number, ResultRow[]>, runs: number) {
  const first = rows[0]!;
  const failures = findGateFailures(
    [...cases].map(([id, [row]]) => ({ id, level: row!.level as CaseLevel })),
    new Map([...cases].map(([id, caseRows]) => [id, caseRows.map((row) => isTrue(row.run_passed))])),
    runs,
  );
  const lost = rows.filter((row) => !isRecorded(row)).length;
  const facts = [
    ["Experiment", `<code>${escape(first.experiment)}</code>`],
    ["Start", `${escape(first.experiment_started_at.slice(0, 16).replace("T", " "))} UTC`],
    ["Total time", duration(suiteTime(rows))],
    ["Runs", `${countPasses(rows, "run_passed")} of ${rows.length} pass${lost ? `, ${lost} ${NOT_RECORDED}` : ""}`],
    ["Assistant", `<code>${escape(first.assistant_model)}</code>, fallback <code>${escape(first.fallback_model)}</code>`],
    ["Judge order", `<code>${escape(first.decision_judge_model)}</code>, fallback <code>${escape(first.judge_model)}</code>`],
    ["Judged by", renderJudges(rows.filter(isRecorded))],
    ["Temperature", escape(first.temperature || "the default of the provider")],
    ["Prompt version", `<code>${escape(first.prompt_version)}</code>`],
    [
      "Commit",
      `<code>${escape(first.commit.slice(0, 7))}</code>${isTrue(first.uncommitted_changes) ? " with uncommitted changes" : ""}`,
    ],
  ];
  const links = failures.map(
    ({ id, passed, required }) => `<a href="#eval-case-${id}">case ${id}</a> (${passed} of ${runs}, needs ${required})`,
  );

  return [
    failures.length
      ? `<div class="note"><b>The gate failed</b> Below their level: ${links.join(", ")}.</div>`
      : `<div class="goal"><b>The gate passed</b> Each case met its level.</div>`,
    `<table>${facts.map(([name, value]) => `<tr><th>${name}</th><td>${value}</td></tr>`).join("")}</table>`,
  ].join("\n");
}

export function updateResultsPage(page: string, rows: ResultRow[]) {
  if (rows.length === 0) throw new Error("There are no results to show");

  const cases = new Map<number, ResultRow[]>();
  for (const row of rows) cases.set(Number(row.case_id), [...(cases.get(Number(row.case_id)) ?? []), row]);

  const markers = new Set([...page.matchAll(MARKER)].map(([, name]) => name));
  if (!markers.has("overview")) throw new Error("The page has no marker for the overview");
  for (const id of cases.keys()) {
    if (!markers.has(`badge-${id}`) || !markers.has(`case-${id}`)) {
      throw new Error(`The page has no markers for Eval Case ${id}`);
    }
  }

  // A case with fewer runs than the others lost some of them.
  const runs = Math.max(...[...cases.values()].map((caseRows) => caseRows.length));

  const render = (name: string) => {
    if (name === "overview") return renderOverview(rows, cases, runs);
    const [kind, id] = name.split("-");
    const caseRows = cases.get(Number(id));
    return kind === "badge" ? renderBadge(caseRows, runs) : `\n${renderCase(caseRows)}\n`;
  };

  return page.replace(
    MARKER,
    (_, name: string) => `<!-- eval-results:${name} -->${render(name)}<!-- /eval-results:${name} -->`,
  );
}
