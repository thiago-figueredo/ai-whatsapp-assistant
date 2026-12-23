import { z } from "zod";
import { INTAKE_FIELDS_SCHEMA, WORKFLOW_TITLE_SCHEMA } from "./business-config.schema";

export const WORKFLOW_UPDATE_SCHEMA = z.strictObject({
  slug: z.string().regex(/^[a-z0-9_-]+$/),
  title: WORKFLOW_TITLE_SCHEMA,
  whenToUse: z.string().min(1),
  intakeFields: INTAKE_FIELDS_SCHEMA,
  completionMessage: z.string().min(1).max(4096),
});

export const WORKFLOW_CREATE_SCHEMA = WORKFLOW_UPDATE_SCHEMA.extend({ businessId: z.uuid() });

export type WorkflowUpdate = z.infer<typeof WORKFLOW_UPDATE_SCHEMA>;
export type WorkflowCreate = z.infer<typeof WORKFLOW_CREATE_SCHEMA>;
