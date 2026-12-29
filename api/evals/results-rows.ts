import type { BusinessName } from "./names";
import { SCORER_KEYS, type ScorerKey } from "./scorer-keys";

export type Experiment = {
  id: string;
  name: string;
  business: BusinessName;
  startedAt: string;
  metadata: Record<string, unknown>;
};

export type ExperimentRun = {
  id: string;
  name: string;
  start_time: string;
  outputs?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

export type ExperimentFeedback = {
  run_id: string;
  key: string;
  score?: number | boolean | null;
  comment?: string | null;
};

export const RESULT_COLUMNS = [
  "business",
  "experiment",
  "experiment_id",
  "experiment_started_at",
  "commit",
  "uncommitted_changes",
  "prompt_version",
  "temperature",
  "assistant_model",
  "fallback_model",
  "decision_judge_model",
  "judge_model",
  "case_id",
  "case_name",
  "level",
  "run",
  "run_id",
  "run_started_at",
  "run_passed",
  ...SCORER_KEYS.flatMap((key) => [key, `${key}_reason`] as const),
  "latency_ms",
  "duration_ms",
  "input_tokens",
  "output_tokens",
  "reply",
  "options",
  "primary_intent",
  "workflow",
  "needs_human",
  "collected_data",
  "error",
  "judged_by",
] as const;

export const NOT_RECORDED = "not recorded";

export type ResultRow = Record<(typeof RESULT_COLUMNS)[number], string>;

const toText = (value: unknown) => {
  if (value === undefined || value === null) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

function parseRunName(name: string) {
  const match = /^(\d+)\. (.+)$/.exec(name);
  if (!match) throw new Error(`The run name "${name}" has no Eval Case number`);
  return { caseId: Number(match[1]), caseName: match[2]! };
}

export function toResultRows(
  experiment: Experiment,
  runs: ExperimentRun[],
  feedback: ExperimentFeedback[],
  { allowLostRuns = false } = {},
): ResultRow[] {
  const scores = new Map(feedback.map((item) => [`${item.run_id} ${item.key}`, item]));
  const recordedRuns = new Set(feedback.map((item) => item.run_id));
  const runNumbers = new Map<number, number>();
  const { metadata } = experiment;

  return runs
    .map((run) => ({ run, ...parseRunName(run.name) }))
    .sort((a, b) => a.caseId - b.caseId || a.run.start_time.localeCompare(b.run.start_time))
    .map(({ run, caseId, caseName }) => {
      const isLost = !recordedRuns.has(run.id);
      if (isLost && !allowLostRuns) {
        throw new Error(
          `LangSmith has no scores for a run of "${run.name}". Wait, then export again. If they do not come, add --allow-lost-runs.`,
        );
      }

      const score = (key: string) => {
        const item = scores.get(`${run.id} ${key}`);
        if (item?.score === undefined || item.score === null) {
          throw new Error(`LangSmith has no "${key}" score for a run of "${run.name}". Wait, then export again.`);
        }
        return item;
      };
      const milliseconds = (key: string) => Math.round(Number(score(key).score) * 1000);
      const unlessLost = (read: () => unknown) => (isLost ? "" : toText(read()));
      const passed = (key: string) => unlessLost(() => Boolean(score(key).score));
      const scorers = Object.fromEntries(
        SCORER_KEYS.flatMap((key) => [
          [key, passed(key)],
          [`${key}_reason`, unlessLost(() => score(key).comment)],
        ]),
      ) as Record<ScorerKey | `${ScorerKey}_reason`, string>;

      const number = (runNumbers.get(caseId) ?? 0) + 1;
      runNumbers.set(caseId, number);
      const outputs = run.outputs ?? {};

      return {
        business: experiment.business,
        experiment: experiment.name,
        experiment_id: experiment.id,
        experiment_started_at: experiment.startedAt,
        commit: toText(metadata.commit),
        uncommitted_changes: toText(metadata.dirty),
        prompt_version: toText(metadata.promptVersion),
        temperature: toText(metadata.temperature),
        assistant_model: toText(metadata.assistantModel),
        fallback_model: toText(metadata.fallbackModel),
        decision_judge_model: toText(metadata.decisionJudgeModel),
        judge_model: toText(metadata.judgeModel),
        case_id: String(caseId),
        case_name: caseName,
        level: toText([run.metadata?.ls_example_dataset_split].flat()[0]),
        run: String(number),
        run_id: run.id,
        run_started_at: run.start_time,
        run_passed: passed("run_passed"),
        ...scorers,
        latency_ms: unlessLost(() => milliseconds("latency_s")),
        duration_ms: unlessLost(() => milliseconds("duration_s")),
        input_tokens: unlessLost(() => score("input_tokens").score),
        output_tokens: unlessLost(() => score("output_tokens").score),
        reply: toText(outputs.reply),
        options: toText(outputs.options),
        primary_intent: toText(outputs.primary_intent),
        workflow: toText(outputs.workflow),
        needs_human: toText(outputs.needs_human),
        collected_data: toText(outputs.collected_data),
        error: isLost ? NOT_RECORDED : toText(outputs.error),
        judged_by: toText(outputs.judged_by),
      };
    });
}
