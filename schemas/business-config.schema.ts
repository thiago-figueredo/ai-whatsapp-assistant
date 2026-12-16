import { z } from "zod";

export const AI_ASSISTANT_SCHEMA = z.object({
  language: z.string().min(1),
  guardrails: z.array(z.string().min(1)),
});

export const INTAKE_FIELD_SCHEMA = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.string().min(1),
  example: z.string(),
});

export const INTAKE_FIELDS_SCHEMA = z
  .array(INTAKE_FIELD_SCHEMA)
  .refine((fields) => new Set(fields.map((f) => f.key)).size === fields.length, {
    message: "Intake field keys must be unique",
  });

export type AIAssistant = z.infer<typeof AI_ASSISTANT_SCHEMA>;
export type IntakeField = z.infer<typeof INTAKE_FIELD_SCHEMA>;
