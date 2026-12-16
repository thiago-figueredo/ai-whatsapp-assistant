import { google } from "@ai-sdk/google";
import { generateText, Output } from "ai";
import { AI_ASSISTANT_OUTPUT_SCHEMA } from "../schemas/ai-assistant-output.schema";
import type { Generate } from "./ai-assistant-reply.service";

const MAX_RETRIES = 2;

export function createGeminiGenerate(modelId: string): Generate {
  return async ({ system, prompt }) => {
    const { output } = await generateText({
      model: google(modelId),
      instructions: system,
      prompt,
      output: Output.object({ schema: AI_ASSISTANT_OUTPUT_SCHEMA }),
      maxRetries: MAX_RETRIES,
    });
    return output;
  };
}

export function withFallback(primary: Generate, fallback: Generate): Generate {
  return async (args) => {
    try {
      return await primary(args);
    } catch (error) {
      console.error(`Default model failed, trying the fallback: ${error instanceof Error ? error.message : error}`);
      return fallback(args);
    }
  };
}
