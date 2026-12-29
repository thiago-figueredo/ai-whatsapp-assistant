import type { Db } from "../../db/client";
import { workflows } from "../../db/schema";
import { createBusiness } from "./business.factory";
import { nextSequence } from "./sequence";

type NewWorkflow = typeof workflows.$inferInsert;

export function buildWorkflow(
  overrides: Partial<NewWorkflow> & Pick<NewWorkflow, "businessId">,
): NewWorkflow {
  const n = nextSequence();
  return {
    slug: `workflow-${n}`,
    title: `Workflow ${n}`,
    whenToUse: "When the customer wants to buy.",
    completionMessage: "Thanks. We will contact you.",
    ...overrides,
  };
}

export async function createWorkflow(db: Db, overrides: Partial<NewWorkflow> = {}) {
  const businessId = overrides.businessId ?? (await createBusiness(db)).id;
  const [workflow] = await db
    .insert(workflows)
    .values(buildWorkflow({ ...overrides, businessId }))
    .returning();
  return workflow!;
}
