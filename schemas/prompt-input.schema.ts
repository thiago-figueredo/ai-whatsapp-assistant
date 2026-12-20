import { z } from "zod";
import { deduplicateIntakeFields } from "../utils/intake.utils";
import { AI_ASSISTANT_SCHEMA, INTAKE_FIELD_SCHEMA, WORKFLOW_TITLE_SCHEMA } from "./business-config.schema";

export const PROMPT_BUSINESS_SCHEMA = z.object({
  name: z.string().min(1),
  summary: z.string().min(1),
  services: z.array(z.string().min(1)),
  aiAssistant: AI_ASSISTANT_SCHEMA,
  welcomeMessage: z.string().min(1).nullable(),
});

export const PROMPT_WORKFLOW_SCHEMA = z.object({
  slug: z.string().min(1),
  whenToUse: z.string().min(1),
  intakeFields: z.array(INTAKE_FIELD_SCHEMA).transform(deduplicateIntakeFields),
  completionMessage: z.string().min(1),
  title: WORKFLOW_TITLE_SCHEMA.nullable(),
});

export type PromptBusiness = z.infer<typeof PROMPT_BUSINESS_SCHEMA>;
export type PromptWorkflow = z.infer<typeof PROMPT_WORKFLOW_SCHEMA>;
