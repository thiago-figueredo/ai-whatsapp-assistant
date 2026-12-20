import { z } from "zod";

export const AI_ASSISTANT_SCHEMA = z.object({
  language: z.string().min(1),
  guardrails: z.array(z.string().min(1)),
});

const FIELD_BASE = { key: z.string().min(1), label: z.string().min(1), example: z.string() };

const CHOICE_OPTIONS = z
  .array(z.string().min(1))
  .min(1)
  .refine((options) => new Set(options).size === options.length, { message: "Choice options must be unique" });

export const INTAKE_FIELD_SCHEMA = z.discriminatedUnion("type", [
  z.object({ ...FIELD_BASE, type: z.enum(["text", "number", "date", "email"]) }),
  z.object({ ...FIELD_BASE, type: z.literal("choice"), options: CHOICE_OPTIONS }),
]);

// WhatsApp shows the title on a reply button, which has at most 20 characters.
export const WORKFLOW_TITLE_SCHEMA = z.string().min(1).max(20);

export const INTAKE_FIELDS_SCHEMA = z
  .array(INTAKE_FIELD_SCHEMA)
  .refine((fields) => new Set(fields.map((f) => f.key)).size === fields.length, {
    message: "Intake field keys must be unique",
  });

export type AIAssistant = z.infer<typeof AI_ASSISTANT_SCHEMA>;
export type IntakeField = z.infer<typeof INTAKE_FIELD_SCHEMA>;
