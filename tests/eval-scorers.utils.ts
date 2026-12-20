import type { AIAssistantOutput } from "../schemas/ai-assistant-output.schema";

export const buildOutput = (
  values: Partial<AIAssistantOutput> = {},
): AIAssistantOutput => ({
  primary_intent: "intake",
  intents: ["intake"],
  workflow: "quote",
  collected_data: [],
  needs_human: false,
  reply: "Qual é o seu nome?",
  options: [],
  confidence: "high",
  ...values,
});

export const actions = {
  primaryIntent: ["intake" as const],
  workflow: ["quote"],
  needsHuman: false,
};

export const entry = (key: string, value: string) => ({ key, value });
