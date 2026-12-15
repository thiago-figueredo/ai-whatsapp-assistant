import { z } from "zod";

export const PROFILE_SCHEMA = z.object({
  summary: z.string().min(1),
  services: z.array(z.string().min(1)),
});

export const ASSISTANT_SCHEMA = z.object({
  language: z.string().min(1),
  guardrails: z.array(z.string().min(1)),
});

export const INTAKE_FIELD_SCHEMA = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.string().min(1),
  // Shown to the customer, for example "350 kWh".
  example: z.string(),
});

export const INTAKE_FIELDS_SCHEMA = z
  .array(INTAKE_FIELD_SCHEMA)
  .refine((fields) => new Set(fields.map((f) => f.key)).size === fields.length, {
    message: "Intake field keys must be unique",
  });

export type Profile = z.infer<typeof PROFILE_SCHEMA>;
export type Assistant = z.infer<typeof ASSISTANT_SCHEMA>;
export type IntakeField = z.infer<typeof INTAKE_FIELD_SCHEMA>;
