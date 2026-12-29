import { google } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
  type FlexibleSchema,
  generateText,
  Output,
  tool,
  type LanguageModel,
  type LanguageModelUsage,
} from "ai";
import type { Generate } from "./ai-assistant-reply.service";
import { logger } from "../lib/logger";
import { errorFields } from "../utils/error.utils";

const MAX_RETRIES = 2;
// The free endpoint sometimes answers only after 5 minutes. A customer must not wait for that, so Gemini answers.
export const KILO_TIMEOUT_MS = 30_000;

export const kilo = createOpenAICompatible({
  name: "kilo",
  baseURL: "https://ai-gateway.kilo.ai/api/v1",
  apiKey: process.env.KILO_API_KEY,
});

type OnUsage = (usage: LanguageModelUsage) => void;

type ModelSettings = Pick<Parameters<typeof generateText>[0], "providerOptions">;

async function logModelCall<T>(model: LanguageModel, call: () => Promise<T & { usage: LanguageModelUsage }>) {
  const modelId = typeof model === "string" ? model : model.modelId;
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);
  const provider = typeof model === "string" ? undefined : model.provider;
  const fields = { model: modelId, provider };
  logger.info({ event: "model.requested", ...fields, maxRetries: MAX_RETRIES }, "Model request started");
  try {
    const result = await call();
    const { inputTokens, outputTokens } = result.usage;
    logger.info(
      { event: "model.answered", ...fields, durationMs: elapsed(), inputTokens, outputTokens },
      "Model answered",
    );
    return result;
  } catch (error) {
    logger.warn(
      { event: "model.failed", ...fields, reason: errorFields(error).errorMessage, durationMs: elapsed(), ...errorFields(error) },
      "Model request failed",
    );
    throw error;
  }
}

const modelNameOf = (generate: object) => (generate as { modelName?: string }).modelName;
const named = <T extends object>(generate: T, model: LanguageModel) =>
  Object.assign(generate, { modelName: typeof model === "string" ? model : model.modelId });

type ModelIds = { kilo: string; gemini: string; geminiFallback: string };

function createLLM(
  model: LanguageModel,
  settings: ModelSettings,
  onUsage?: OnUsage,
): Generate {
  return named<Generate>(async ({ system, messages, schema }) => {
    const { output, usage } = await logModelCall(model, () =>
      generateText({
        ...settings,
        model,
        instructions: system,
        messages,
        output: Output.object({ schema }),
        maxRetries: MAX_RETRIES,
      }),
    );
    onUsage?.(usage);
    return output;
  }, model);
}

export const createGeminiGenerate = (modelId: string, onUsage?: OnUsage) =>
  createLLM(google(modelId), {}, onUsage);

// With a response format, the free endpoint ends the reply at its first line break, so the answer is a tool call.
type ToolCallSettings = Pick<Parameters<typeof generateText>[0], "providerOptions" | "temperature" | "timeout"> & {
  toolChoice: "auto" | { type: "tool"; toolName: "answer" };
};

export function createToolCallGenerate(
  model: LanguageModel,
  settings: ToolCallSettings,
  onUsage?: OnUsage,
): Generate<FlexibleSchema> {
  return named<Generate<FlexibleSchema>>(async ({ system, messages, schema }) => {
    const { toolCalls, usage } = await logModelCall(model, () =>
      generateText({
        ...settings,
        model,
        instructions: system,
        messages,
        tools: { answer: tool({ description: "Send the answer.", inputSchema: schema }) },
        maxRetries: MAX_RETRIES,
      }),
    );
    onUsage?.(usage);
    const [call] = toolCalls;
    if (!call || call.invalid) throw new Error("The model gave no valid answer");
    return call.input;
  }, model);
}

type SamplingSettings = Pick<Parameters<typeof generateText>[0], "temperature">;

export const createKiloGenerate = (modelId: string, onUsage?: OnUsage, sampling: SamplingSettings = {}) =>
  createToolCallGenerate(
    kilo(modelId),
    {
      ...sampling,
      timeout: KILO_TIMEOUT_MS,
      toolChoice: { type: "tool", toolName: "answer" },
      providerOptions: { kilo: { reasoning: { enabled: false } } },
    },
    onUsage,
  );

export function withFallback<Schema>(primary: Generate<Schema>, fallback: Generate<Schema>): Generate<Schema> {
  const generate: Generate<Schema> = async (args) => {
    try {
      return await primary(args);
    } catch (error) {
      logger.error(
        {
          event: "model.fallback",
          fallbackFrom: modelNameOf(primary),
          model: modelNameOf(fallback),
          reason: errorFields(error).errorMessage,
          ...errorFields(error),
        },
        "Model failed, trying the fallback",
      );
      return fallback(args);
    }
  };
  return Object.assign(generate, { modelName: modelNameOf(primary) });
}

export const createAssistantGenerate = (models: ModelIds, onUsage?: OnUsage, sampling?: SamplingSettings) =>
  withFallback(
    createKiloGenerate(models.kilo, onUsage, sampling),
    withFallback(
      createGeminiGenerate(models.gemini, onUsage),
      createGeminiGenerate(models.geminiFallback, onUsage),
    ),
  );
