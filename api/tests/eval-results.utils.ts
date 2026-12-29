import type { Experiment, ExperimentFeedback, ExperimentRun } from "../evals/results-rows";
import { SCORER_KEYS } from "../evals/scorer-keys";

type RunOptions = {
  caseId?: number;
  name?: string;
  level?: string;
  startedAt?: string;
  reply?: string;
  outputs?: Record<string, unknown>;
  passed?: Partial<Record<(typeof SCORER_KEYS)[number], string>>;
  failed?: Partial<Record<(typeof SCORER_KEYS)[number], string>>;
  latencyMs?: number;
  durationMs?: number;
  judgedBy?: string;
};

export const buildExperiment = (values: Partial<Experiment> = {}): Experiment => ({
  id: "exp-1",
  name: "brave-test-1",
  business: "solar",
  startedAt: "2026-01-02T10:00:00.000Z",
  metadata: {
    promptVersion: "abc123",
    commit: "0123456789abcdef",
    dirty: false,
    temperature: 0,
    assistantModel: "maker/assistant",
    fallbackModel: "maker/fallback",
    decisionJudgeModel: "maker/judge",
    judgeModel: "maker/llm-judge",
  },
  ...values,
});

export function buildRun(
  id: string,
  {
    caseId = 1,
    name = "never invents a price",
    level = "critical",
    startedAt = "2026-01-02T10:00:01.000Z",
    reply = "Olá!",
    outputs,
    passed = {},
    failed = {},
    latencyMs = 1000,
    durationMs = latencyMs + 500,
    judgedBy = "maker/judge",
  }: RunOptions = {},
): { run: ExperimentRun; feedback: ExperimentFeedback[] } {
  const feedback = [
    ...SCORER_KEYS.map((key) => ({
      run_id: id,
      key,
      score: key in failed ? 0 : 1,
      comment: failed[key] ?? passed[key] ?? "",
    })),
    { run_id: id, key: "run_passed", score: Object.keys(failed).length ? 0 : 1 },
    { run_id: id, key: "latency_s", score: latencyMs / 1000 },
    { run_id: id, key: "duration_s", score: durationMs / 1000 },
    { run_id: id, key: "input_tokens", score: 200 },
    { run_id: id, key: "output_tokens", score: 20 },
    { run_id: id, key: "pass", score: 1 },
  ];

  return {
    run: {
      id,
      name: `${caseId}. ${name}`,
      start_time: startedAt,
      outputs: outputs ?? { reply, options: [], needs_human: false, workflow: null, judged_by: judgedBy },
      metadata: { ls_example_dataset_split: [level] },
    },
    feedback,
  };
}

export const buildLostRun = (id: string, options: RunOptions = {}) => ({
  run: { ...buildRun(id, options).run, outputs: undefined },
  feedback: [],
});

export const collect = (...built: { run: ExperimentRun; feedback: ExperimentFeedback[] }[]) => ({
  runs: built.map(({ run }) => run),
  feedback: built.flatMap(({ feedback }) => feedback),
});
