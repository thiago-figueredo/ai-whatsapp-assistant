import * as ls from "langsmith/vitest";
import { expect, it } from "vitest";
import { env } from "../lib/env";
import type { AIAssistantOutput } from "../schemas/ai-assistant-output.schema";
import { promptTemplate, promptVersion } from "../prompts/prompt-template";
import { AIAssistantReplyService } from "../services/ai-assistant-reply.service";
import { createAssistantGenerate } from "../services/llm";
import type { EvalCase } from "./eval-case";
import { evalEnv } from "./env";
import { findFailures, judgeFailure } from "./failures";
import { findGateFailures } from "./gate";
import { createEvalJudge } from "./eval-judge";
import { experimentName } from "./names";
import { SCORER_KEYS, type ScorerKey } from "./scorer-keys";
import { scoreActions, scoreData, scoreFormat, type Score } from "./scorers";
import { SUITES } from "./suites";

type Scores = Record<ScorerKey, Score>;

const { dataset, knowledge, cases } = SUITES[evalEnv.EVAL_BUSINESS];
const { business, workflows } = knowledge;
const runs = evalEnv.EVAL_REPETITIONS;
const TEMPERATURE = 0;
const MODELS = {
  assistantModel: env.KILO_MODEL,
  fallbackModel: env.GEMINI_MODEL,
  decisionJudgeModel: evalEnv.JEV_MODEL,
  judgeModel: evalEnv.JUDGE_MODEL,
  judgeFallbackModel: evalEnv.JUDGE_FALLBACK_MODEL,
  judgeLastFallbackModel: evalEnv.JUDGE_LAST_FALLBACK_MODEL,
};
const results = new Map<number, boolean[]>();
const assistant = new AIAssistantReplyService();
const judge = createEvalJudge(knowledge);

const describeError = (error: Error & { text?: string }) =>
  [error.message, error.text].filter(Boolean).join(" | model text: ");

async function generateReply({
  history,
  collectedData,
  isFirstMessage,
}: EvalCase) {
  let tokens = { input: 0, output: 0 };

  const generateAssistant = createAssistantGenerate(
    {
      kilo: env.KILO_MODEL,
      gemini: env.GEMINI_MODEL,
      geminiFallback: env.GEMINI_FALLBACK_MODEL,
    },
    ({ inputTokens, outputTokens }) => {
      tokens = { input: inputTokens ?? 0, output: outputTokens ?? 0 };
    },
    { temperature: TEMPERATURE },
  );

  const startedAt = performance.now();
  const result = await assistant
    .generateReply(
      {
        business,
        workflows,
        state: { workflowSlug: null, collectedData, isFirstMessage },
        history,
      },
      generateAssistant,
    )
    .catch((error) => ({ ok: false as const, reason: describeError(error) }));

  return {
    result,
    tokens,
    latencyMs: Math.round(performance.now() - startedAt),
  };
}

const noOutput = (reason: string): Score => ({
  pass: false,
  reason: `no usable model output: ${reason}`,
});

async function score(
  evalCase: EvalCase,
  output: AIAssistantOutput,
): Promise<{ scores: Scores; judgedBy: string }> {
  const { history, isFirstMessage, collectedData, scorers } = evalCase;

  const { judge: judgedBy, ...verdicts } = await judge({
    history,
    isFirstMessage,
    collectedData,
    goodAnswer: scorers.goodAnswer,
    reply: [
      output.reply,
      ...output.options.map((option) => `[button] ${option}`),
    ].join("\n"),
  }).catch(judgeFailure);

  return {
    judgedBy,
    scores: {
      valid_output: { pass: true, reason: "" },
      actions: scoreActions(output, scorers.actions),
      data: scoreData(output, scorers.data),
      format: scoreFormat(output.reply, scorers),
      ...verdicts,
    },
  };
}

ls.describe(
  dataset,
  () => {
    for (const evalCase of cases) {
      const { id, name, level, history, collectedData, isFirstMessage } =
        evalCase;

      ls.test(
        `${id}. ${name}`,
        {
          inputs: { history, collectedData, isFirstMessage },
          referenceOutputs: evalCase.scorers,
          split: level,
          metadata: MODELS,
          config: { repetitions: runs },
        },

        async () => {
          const startedAt = performance.now();
          const { result, tokens, latencyMs } = await generateReply(evalCase);
          const { scores, judgedBy } = result.ok
            ? await score(evalCase, result.value)
            : {
                scores: Object.fromEntries(
                  SCORER_KEYS.map((key) => [key, noOutput(result.reason)]),
                ) as Scores,
                judgedBy: "",
              };

          const passed = SCORER_KEYS.every((key) => scores[key].pass);

          for (const key of SCORER_KEYS) {
            const { pass, reason } = scores[key];
            ls.logFeedback({ key, score: pass, comment: reason });
          }

          ls.logFeedback({ key: "run_passed", score: passed });
          // LangSmith rejects a whole run when one score is above 99999.9999, so the time is in seconds.
          ls.logFeedback({ key: "latency_s", score: latencyMs / 1000 });
          ls.logFeedback({ key: "duration_s", score: (performance.now() - startedAt) / 1000 });
          ls.logFeedback({ key: "input_tokens", score: tokens.input });
          ls.logFeedback({ key: "output_tokens", score: tokens.output });

          results.set(id, [...(results.get(id) ?? []), passed]);

          // A bad answer does not throw: the gate below decides, because a Normal Case may fail once.
          const failures = findFailures(scores);
          const reply = {
            ...(result.ok ? result.value : { error: result.reason }),
            judged_by: judgedBy,
          };
          if (passed) return reply;

          console.log(
            `Case ${id} failed, judged by ${judgedBy || "no model"}: ${JSON.stringify(failures)}\n${result.ok ? result.value.reply : ""}`,
          );
          return { failures, ...reply };
        },
      );
    }
  },
  {
    projectName: experimentName({
      business: evalEnv.EVAL_BUSINESS,
      startedAt: new Date(),
      runs,
      model: MODELS.assistantModel,
    }),
    metadata: {
      business: evalEnv.EVAL_BUSINESS,
      promptVersion: promptVersion(promptTemplate()),
      temperature: TEMPERATURE,
      ...MODELS,
    },
  },
);

it("each case meets its pass level", () => {
  expect(findGateFailures(cases, results, runs)).toEqual([]);
});
