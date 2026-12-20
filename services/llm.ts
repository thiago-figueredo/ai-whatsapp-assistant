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
  logger.info({ model: modelId }, "Model request started");
  try {
    const result = await call();
    logger.info({ model: modelId, durationMs: elapsed(), usage: result.usage }, "Model answered");
    return result;
  } catch (error) {
    logger.warn({ model: modelId, durationMs: elapsed(), ...errorFields(error) }, "Model request failed");
    throw error;
  }
}

type ModelIds = { kilo: string; gemini: string; geminiFallback: string };

function createLLM(
  model: LanguageModel,
  settings: ModelSettings,
  onUsage?: OnUsage,
): Generate {
  return async ({ system, messages, schema }) => {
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
  };
}

export const createGeminiGenerate = (modelId: string, onUsage?: OnUsage) =>
  createLLM(google(modelId), {}, onUsage);

// With a response format, the free endpoint ends the reply at its first line break, so the answer is a tool call.
type ToolCallSettings = Pick<Parameters<typeof generateText>[0], "providerOptions" | "temperature"> & {
  toolChoice: "auto" | { type: "tool"; toolName: "answer" };
};

export function createToolCallGenerate(
  model: LanguageModel,
  settings: ToolCallSettings,
  onUsage?: OnUsage,
): Generate<FlexibleSchema> {
  return async ({ system, messages, schema }) => {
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
  };
}

export const createKiloGenerate = (modelId: string, onUsage?: OnUsage) =>
  createToolCallGenerate(
    kilo(modelId),
    {
      toolChoice: { type: "tool", toolName: "answer" },
      providerOptions: { kilo: { reasoning: { enabled: false } } },
    },
    onUsage,
  );

export function withFallback<Schema>(primary: Generate<Schema>, fallback: Generate<Schema>): Generate<Schema> {
  return async (args) => {
    try {
      return await primary(args);
    } catch (error) {
      logger.error(errorFields(error), "Model failed, trying the fallback");
      return fallback(args);
    }
  };
}

export const createAssistantGenerate = (models: ModelIds, onUsage?: OnUsage) =>
  withFallback(
    createKiloGenerate(models.kilo, onUsage),
    withFallback(
      createGeminiGenerate(models.gemini, onUsage),
      createGeminiGenerate(models.geminiFallback, onUsage),
    ),
  );
