import * as ls from "langsmith/vitest";
import { expect, it } from "vitest";
import { env } from "../lib/env";
import type { AIAssistantOutput } from "../schemas/ai-assistant-output.schema";
import { promptTemplate, promptVersion } from "../prompts/prompt-template";
import { AIAssistantReplyService } from "../services/ai-assistant-reply.service";
import { createAssistantGenerate } from "../services/llm";
import { business, workflows } from "./business";
import { CASES, type EvalCase } from "./cases";
import { evalEnv } from "./env";
import { findFailures, judgeFailure } from "./failures";
import { findGateFailures } from "./gate";
import { createEvalJudge } from "./eval-judge";
import { scoreActions, scoreData, scoreFormat, type Score } from "./scorers";

const SCORERS = [
  "valid_output",
  "actions",
  "data",
  "format",
  "facts_and_guardrails",
  "tone_and_next_step",
] as const;

type Scores = Record<(typeof SCORERS)[number], Score>;

const runs = evalEnv.EVAL_REPETITIONS;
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
const judge = createEvalJudge();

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
): Promise<Scores> {
  const { history, isFirstMessage, collectedData, goodAnswer } = evalCase;
  const { requiredStart, requiredReply, boldFieldLines } = evalCase;

  const { facts, tone } = await judge({
    history,
    isFirstMessage,
    collectedData,
    goodAnswer,
    reply: [output.reply, ...output.options.map((option) => `[button] ${option}`)].join("\n"),
  }).catch(judgeFailure);

  return {
    valid_output: { pass: true, reason: "" },
    actions: scoreActions(output, evalCase.actions),
    data: scoreData(output, evalCase.data),
    format: scoreFormat(output.reply, {
      requiredStart,
      requiredReply,
      boldFieldLines,
    }),
    facts_and_guardrails: facts,
    tone_and_next_step: tone,
  };
}

ls.describe(
  "whatsapp-ai-assistant",
  () => {
    for (const evalCase of CASES) {
      const { id, name, level, history, collectedData, isFirstMessage } =
        evalCase;

      ls.test(
        `${id}. ${name}`,
        {
          inputs: { history, collectedData, isFirstMessage },
          referenceOutputs: {
            actions: evalCase.actions,
            data: evalCase.data,
            goodAnswer: evalCase.goodAnswer,
            requiredReply: evalCase.requiredReply,
            boldFieldLines: evalCase.boldFieldLines,
          },
          split: level,
          metadata: MODELS,
          config: { repetitions: runs },
        },

        async () => {
          const { result, tokens, latencyMs } = await generateReply(evalCase);
          const scores = result.ok
            ? await score(evalCase, result.value)
            : (Object.fromEntries(
                SCORERS.map((key) => [key, noOutput(result.reason)]),
              ) as Scores);

          const passed = SCORERS.every((key) => scores[key].pass);

          for (const key of SCORERS) {
            const { pass, reason } = scores[key];
            ls.logFeedback({ key, score: pass, comment: reason });
          }

          ls.logFeedback({ key: "run_passed", score: passed });
          ls.logFeedback({ key: "latency_ms", score: latencyMs });
          ls.logFeedback({ key: "input_tokens", score: tokens.input });
          ls.logFeedback({ key: "output_tokens", score: tokens.output });

          results.set(id, [...(results.get(id) ?? []), passed]);

          // A bad answer does not throw: the gate below decides, because a Normal Case may fail once.
          const failures = findFailures(scores);
          const reply = result.ok ? result.value : { error: result.reason };
          if (passed) return reply;

          console.log(`Case ${id} failed: ${JSON.stringify(failures)}\n${result.ok ? result.value.reply : ""}`);
          return { failures, ...reply };
        },
      );
    }
  },
  {
    metadata: {
      promptVersion: promptVersion(promptTemplate()),
      ...MODELS,
    },
  },
);

it("each case meets its pass level", () => {
  expect(findGateFailures(CASES, results, runs)).toEqual([]);
});
