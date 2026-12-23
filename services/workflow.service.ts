import type { UnitOfWork } from "../db/repositories/unit-of-work";
import { logger } from "../lib/logger";
import type { WorkflowCreate, WorkflowUpdate } from "../schemas/workflow.schema";

export class WorkflowService {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  create(workflow: WorkflowCreate) {
    const { businessId, slug } = workflow;
    return this.unitOfWork.run(async ({ workflows }) => {
      if (!(await workflows.businessExists(businessId))) {
        return rejected("business_not_found", "the business does not exist", { businessId });
      }
      const id = await workflows.insert(workflow);
      if (!id) return rejected("slug_taken", "the business already has this slug", { businessId, slug });

      logger.info({ event: "workflow.created", workflowId: id, businessId, slug }, "Workflow created");
      return { result: "saved" as const, id };
    });
  }

  update(id: string, changes: WorkflowUpdate) {
    return this.unitOfWork.run(async ({ workflows }) => {
      const current = await workflows.findById(id);
      if (!current) return rejected("not_found", "the workflow does not exist", { workflowId: id });

      const owner = await workflows.findIdBySlug(current.businessId, changes.slug);
      if (owner && owner !== id) {
        return rejected("slug_taken", "another workflow has this slug", { workflowId: id, slug: changes.slug });
      }
      await workflows.update(id, changes);

      logger.info({ event: "workflow.updated", workflowId: id, slug: changes.slug }, "Workflow updated");
      return { result: "saved" as const, id };
    });
  }
}

function rejected<Result extends string>(result: Result, reason: string, fields: Record<string, string>) {
  logger.warn({ event: "workflow.rejected", result, reason, ...fields }, `Workflow rejected: ${reason}`);
  return { result };
}
