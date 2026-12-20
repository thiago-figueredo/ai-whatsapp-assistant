import { and, eq } from "drizzle-orm";
import type { WorkflowCreate, WorkflowUpdate } from "../../schemas/workflow.schema";
import type { Executor } from "../client";
import { businesses, workflows } from "../schema";

export class WorkflowRepository {
  constructor(private readonly db: Executor) {}

  async businessExists(businessId: string) {
    const rows = await this.db.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId));
    return rows.length > 0;
  }

  async findById(id: string) {
    const [row] = await this.db
      .select({ businessId: workflows.businessId })
      .from(workflows)
      .where(eq(workflows.id, id));
    return row;
  }

  async findIdBySlug(businessId: string, slug: string) {
    const [row] = await this.db
      .select({ id: workflows.id })
      .from(workflows)
      .where(and(eq(workflows.businessId, businessId), eq(workflows.slug, slug)));
    return row?.id;
  }

  async insert(workflow: WorkflowCreate) {
    const [row] = await this.db.insert(workflows).values(workflow).onConflictDoNothing().returning({ id: workflows.id });
    return row?.id;
  }

  async update(id: string, changes: WorkflowUpdate) {
    await this.db.update(workflows).set(changes).where(eq(workflows.id, id));
  }
}
