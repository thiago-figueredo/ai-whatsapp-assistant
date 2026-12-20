import { z } from "zod";

export const INTENT_SCHEMA = z.enum([
  "greeting",
  "question",
  "intake",
  "human_request",
  "support",
  "other",
]);

// An array of pairs, not a record: Gemini structured output handles fixed shapes better than open keys.
const COLLECTED_ENTRIES_SCHEMA = z
  .array(z.object({ key: z.string().min(1), value: z.string() }))
  .refine((entries) => new Set(entries.map((e) => e.key)).size === entries.length, {
    message: "Collected data keys must be unique",
  });

export const AI_ASSISTANT_OUTPUT_SCHEMA = z.object({
  primary_intent: INTENT_SCHEMA,
  intents: z.array(INTENT_SCHEMA),
  workflow: z.string().min(1).nullable(),
  collected_data: COLLECTED_ENTRIES_SCHEMA,
  needs_human: z.boolean(),
  reply: z.string().min(1),
  options: z.array(z.string()).default([]),
  confidence: z.enum(["high", "low"]),
});

export function buildOutputSchema(workflowSlugs: string[]) {
  const workflow = workflowSlugs.length > 0 ? z.enum(workflowSlugs).nullable() : z.null();
  return AI_ASSISTANT_OUTPUT_SCHEMA.safeExtend({ workflow });
}

export type OutputSchema = ReturnType<typeof buildOutputSchema> | typeof AI_ASSISTANT_OUTPUT_SCHEMA;

export type AIAssistantOutput = z.infer<typeof AI_ASSISTANT_OUTPUT_SCHEMA>;
