import { z } from "zod";
import { ASSISTANT_SCHEMA, INTAKE_FIELDS_SCHEMA } from "./business-config.schema";

export const PROMPT_BUSINESS_SCHEMA = z.object({
  name: z.string().min(1),
  summary: z.string().min(1),
  services: z.array(z.string().min(1)),
  assistant: ASSISTANT_SCHEMA,
});

export const PROMPT_WORKFLOW_SCHEMA = z.object({
  slug: z.string().min(1),
  whenToUse: z.string().min(1),
  intakeFields: INTAKE_FIELDS_SCHEMA,
  completionMessage: z.string().min(1),
});

export type PromptBusiness = z.infer<typeof PROMPT_BUSINESS_SCHEMA>;
export type PromptWorkflow = z.infer<typeof PROMPT_WORKFLOW_SCHEMA>;
