import {
  AI_ASSISTANT_OUTPUT_SCHEMA,
  type AIAssistantOutput,
} from "../schemas/ai-assistant-output.schema";
import {
  PROMPT_BUSINESS_SCHEMA,
  PROMPT_WORKFLOW_SCHEMA,
} from "../schemas/prompt-input.schema";
import {
  buildSystemPrompt,
  type PromptInput,
} from "../prompts/generic-ai-assistant.prompt";
import { parseConfig, type ConfigResult } from "../utils/config.utils";
import { z } from "zod";

export type ReplyInput = PromptInput & {
  history: string;
};

export type Generate = (args: {
  system: string;
  prompt: string;
}) => Promise<unknown>;

export class AIAssistantReplyService {
  async generateReply(
    input: ReplyInput,
    generate: Generate,
  ): Promise<ConfigResult<AIAssistantOutput>> {
    const business = parseConfig(
      PROMPT_BUSINESS_SCHEMA,
      input.business,
      `business ${input.business.name}`,
    );
    const workflows = parseConfig(
      z.array(PROMPT_WORKFLOW_SCHEMA),
      input.workflows,
      `workflows of ${input.business.name}`,
    );
    if (!business.ok || !workflows.ok) return { ok: false };

    const system = buildSystemPrompt({
      ...input,
      business: business.value,
      workflows: workflows.value,
    });
    const raw = await generate({ system, prompt: input.history });

    const output = parseConfig(
      AI_ASSISTANT_OUTPUT_SCHEMA,
      raw,
      `model output for ${input.business.name}`,
    );
    if (!output.ok) return { ok: false };

    const knownSlugs = new Set(workflows.value.map((w) => w.slug));
    if (
      output.value.workflow !== null &&
      !knownSlugs.has(output.value.workflow)
    ) {
      console.error(
        `Invalid model output for ${input.business.name}: unknown workflow`,
        output.value.workflow,
      );
      return { ok: false };
    }
    return output;
  }
}
