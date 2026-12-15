import { z } from "zod";
import { generateText, LanguageModel, Output } from "ai";
import systemPrompt from "../prompts/whatsapp-ai-assistant.prompt";

const MAX_RETRIES = 3;

type GenerateTextProps<T> = {
  prompt: string;
  models: LanguageModel[];
  outputSchema: z.ZodType<T>;
};

export class AIService {
  static async generateText<T>({
    prompt,
    models,
    outputSchema,
  }: GenerateTextProps<T>): Promise<T> {
    let lastError: unknown = new Error("No model to call");

    for (const model of models) {
      try {
        const { output } = await generateText({
          model,
          instructions: systemPrompt,
          prompt,
          output: Output.object({ schema: outputSchema }),
          maxRetries: MAX_RETRIES,
        });

        return output as T;
      } catch (error) {
        lastError = error;
        const name = typeof model === "string" ? model : model.modelId;
        console.error(`Model ${name} failed: ${(error as Error).message}`);
      }
    }

    throw lastError;
  }
}
