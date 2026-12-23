import { ChatGroq } from "@langchain/groq";
import { logger } from "../lib/logger";
import { createToolCallGenerate, kilo, withFallback } from "../services/llm";
import { business, workflows } from "./business";
import { evalEnv } from "./env";
import type { Generate } from "../services/ai-assistant-reply.service";
import { createJudge, createThrottle, VERDICT_SCHEMA } from "./judge";

// The free Groq plan allows 8K tokens per minute, about 5 judge calls.
const GROQ_INTERVAL_MS = 12_000;
const MAX_RETRIES = 6;
// The free plan rejects a Qwen request that can return more than 1,000 tokens.
const QWEN_MAX_TOKENS = 600;
// The Kilo limit is shared with the assistant, so a busy judge must not use it for retries on every reply.
const FAILED_MODEL_PAUSE_MS = 10 * 60_000;

function createGroqGenerate(modelId: string) {
  // LangChain allows native JSON Schema only for the GPT-OSS models.
  const isGptOss = modelId.startsWith("openai/gpt-oss");
  const model = new ChatGroq({
    model: modelId,
    temperature: 0,
    maxTokens: isGptOss ? undefined : QWEN_MAX_TOKENS,
    maxRetries: MAX_RETRIES,
  }).withStructuredOutput(VERDICT_SCHEMA, { name: "verdict", method: isGptOss ? "jsonSchema" : "functionCalling" });
  const throttle = createThrottle(GROQ_INTERVAL_MS);

  return async ({ messages }: { messages: { content: string }[] }) => {
    await throttle();
    return model.invoke(messages[0]!.content);
  };
}

type JudgeGenerate = Generate<typeof VERDICT_SCHEMA>;

const withJudgeName = (modelName: string, generate: JudgeGenerate): JudgeGenerate =>
  Object.assign(
    async (args: Parameters<JudgeGenerate>[0]) => ({ ...VERDICT_SCHEMA.parse(await generate(args)), judge: modelName }),
    { modelName },
  );

function withPauseAfterFailure(modelName: string, generate: JudgeGenerate): JudgeGenerate {
  let pausedUntil = 0;

  return Object.assign(
    async (args: Parameters<JudgeGenerate>[0]) => {
      if (Date.now() < pausedUntil) {
        logger.info({ event: "judge.model_skipped", model: modelName, reason: "it failed a short time ago" }, "Judge model skipped");
        throw new Error(`${modelName} is paused after a failure`);
      }
      try {
        return await generate(args);
      } catch (error) {
        pausedUntil = Date.now() + FAILED_MODEL_PAUSE_MS;
        logger.warn({ event: "judge.model_paused", model: modelName, pauseMs: FAILED_MODEL_PAUSE_MS }, "Judge model paused");
        throw error;
      }
    },
    { modelName },
  );
}

export function createLlmJudge() {
  const { JUDGE_MODEL, JUDGE_FALLBACK_MODEL, JUDGE_LAST_FALLBACK_MODEL } = evalEnv;

  const generate = withFallback<typeof VERDICT_SCHEMA>(
    withPauseAfterFailure(
      JUDGE_MODEL,
      withJudgeName(
        JUDGE_MODEL,
        createToolCallGenerate(kilo(JUDGE_MODEL), {
          temperature: 0,
          toolChoice: { type: "tool", toolName: "answer" },
        }),
      ),
    ),
    withFallback(
      withPauseAfterFailure(
        JUDGE_FALLBACK_MODEL,
        withJudgeName(JUDGE_FALLBACK_MODEL, createGroqGenerate(JUDGE_FALLBACK_MODEL)),
      ),
      withJudgeName(JUDGE_LAST_FALLBACK_MODEL, createGroqGenerate(JUDGE_LAST_FALLBACK_MODEL)),
    ),
  );

  return createJudge(
    (prompt) =>
      generate({
        system: "Judge the reply. Follow the instructions in the message. Send the verdicts with the answer tool.",
        messages: [{ role: "user", content: prompt }],
        schema: VERDICT_SCHEMA,
      }),
    { business, workflows },
  );
}
