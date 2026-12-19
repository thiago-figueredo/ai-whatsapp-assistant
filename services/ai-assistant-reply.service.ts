import {
  buildOutputSchema,
  type AIAssistantOutput,
  type OutputSchema,
} from "../schemas/ai-assistant-output.schema";
import {
  PROMPT_BUSINESS_SCHEMA,
  PROMPT_WORKFLOW_SCHEMA,
  type PromptWorkflow,
} from "../schemas/prompt-input.schema";
import {
  buildSystemPrompt,
  type PromptInput,
  type PromptState,
} from "../prompts/generic-ai-assistant.prompt";
import { parseConfig } from "../utils/config.utils";
import { z } from "zod";
import { logger } from "../lib/logger";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ReplyInput = PromptInput & {
  history: ChatMessage[];
};

export type ReplyResult =
  | { ok: true; value: AIAssistantOutput }
  | { ok: false; reason: string };

export type Generate<Schema = OutputSchema> = (args: {
  system: string;
  messages: ChatMessage[];
  schema: Schema;
}) => Promise<unknown>;

export class AIAssistantReplyService {
  async generateReply(
    input: ReplyInput,
    generate: Generate,
  ): Promise<ReplyResult> {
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

    if (!business.ok || !workflows.ok) {
      return { ok: false, reason: "the business config is invalid" };
    }

    const system = buildSystemPrompt({
      ...input,
      business: business.value,
      workflows: workflows.value,
    });

    const schema = buildOutputSchema(workflows.value.map((w) => w.slug));
    const raw = await generate({ system, messages: input.history, schema });
    const output = schema.safeParse(raw);

    if (!output.success) {
      const reason = z.prettifyError(output.error);
      logger.error(
        `Invalid model output for ${input.business.name}: ${reason}`,
      );
      return { ok: false, reason };
    }

    return {
      ok: true,
      value: withWelcomeMessage(
        withHumanHandoff(output.data),
        workflows.value,
        input.state,
      ),
    };
  }
}

const HANDOFF_INTENTS: AIAssistantOutput["primary_intent"][] = [
  "human_request",
  "support",
];

// The prompt states this rule, but the model can name the intent and still leave the flag false.
function withHumanHandoff(output: AIAssistantOutput): AIAssistantOutput {
  const needsHandoff = [output.primary_intent, ...output.intents].some(
    (intent) => HANDOFF_INTENTS.includes(intent),
  );
  return needsHandoff ? { ...output, needs_human: true } : output;
}

// The template asks for every field, so it fits only a request that brings no data yet.
function withWelcomeMessage(
  output: AIAssistantOutput,
  workflows: PromptWorkflow[],
  { isFirstMessage }: PromptState,
): AIAssistantOutput {
  const startsWorkflow =
    isFirstMessage &&
    output.primary_intent === "intake" &&
    !output.needs_human &&
    output.collected_data.length === 0;

  const welcome = workflows.find(
    (w) => w.slug === output.workflow,
  )?.welcomeMessage;
  return startsWorkflow && welcome ? { ...output, reply: welcome } : output;
}
