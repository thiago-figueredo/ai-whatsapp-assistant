import { z } from "zod";
import type { BusinessConfigRepository } from "../db/repositories/business-config.repository";
import type { PromptInput } from "../prompts/generic-ai-assistant.prompt";
import {
  PROMPT_BUSINESS_SCHEMA,
  PROMPT_WORKFLOW_SCHEMA,
} from "../schemas/prompt-input.schema";
import { parseConfig, type ConfigResult } from "../utils/config.utils";
import { logger } from "../lib/logger";

export type BusinessConfig = Pick<PromptInput, "business" | "workflows"> & {
  workflowIds: Record<string, string>;
};

export class BusinessConfigService {
  constructor(private readonly configs: BusinessConfigRepository) {}

  async loadForChannel(channelId: string): Promise<ConfigResult<BusinessConfig>> {
    const row = await this.configs.findBusinessByChannelId(channelId);
    if (!row) {
      logger.error(
        { event: "config.invalid", channelId, reason: "no business for the channel" },
        "Invalid config",
      );
      return { ok: false };
    }

    const { id, ...rawBusiness } = row;
    const business = parseConfig(PROMPT_BUSINESS_SCHEMA, rawBusiness, `business ${row.name}`);
    const rows = await this.configs.findWorkflows(id);
    const workflows = parseConfig(
      z.array(PROMPT_WORKFLOW_SCHEMA),
      rows,
      `workflows of ${row.name}`,
    );
    if (!business.ok || !workflows.ok) return { ok: false };

    const workflowIds = Object.fromEntries(rows.map((row) => [row.slug, row.id]));
    return { ok: true, value: { business: business.value, workflows: workflows.value, workflowIds } };
  }
}
