import { asc, eq } from "drizzle-orm";
import type { Executor } from "../client";
import { businesses, channels, workflows } from "../schema";

export class BusinessConfigRepository {
  constructor(private readonly db: Executor) {}

  async findBusinessByChannelId(channelId: string) {
    const [row] = await this.db
      .select({
        id: businesses.id,
        name: businesses.name,
        summary: businesses.summary,
        services: businesses.services,
        aiAssistant: businesses.aiAssistant,
        welcomeMessage: businesses.welcomeMessage,
      })
      .from(channels)
      .innerJoin(businesses, eq(businesses.id, channels.businessId))
      .where(eq(channels.id, channelId));
    return row;
  }

  findWorkflows(businessId: string) {
    return this.db
      .select({
        id: workflows.id,
        slug: workflows.slug,
        whenToUse: workflows.whenToUse,
        intakeFields: workflows.intakeFields,
        completionMessage: workflows.completionMessage,
        title: workflows.title,
      })
      .from(workflows)
      .where(eq(workflows.businessId, businessId))
      .orderBy(asc(workflows.slug));
  }
}
