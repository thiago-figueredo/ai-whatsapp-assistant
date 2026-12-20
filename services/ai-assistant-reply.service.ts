import {
  buildOutputSchema,
  type AIAssistantOutput,
  type OutputSchema,
} from "../schemas/ai-assistant-output.schema";
import {
  PROMPT_BUSINESS_SCHEMA,
  PROMPT_WORKFLOW_SCHEMA,
  type PromptBusiness,
  type PromptWorkflow,
} from "../schemas/prompt-input.schema";
import {
  buildSystemPrompt,
  type PromptInput,
  type PromptState,
} from "../prompts/generic-ai-assistant.prompt";
import { parseConfig } from "../utils/config.utils";
import { appendMissingFields, fixBold, fixFieldLines, fixLineBreaks } from "../utils/whatsapp-format.utils";
import { z } from "zod";
import { intakeAfterReply, type Intake } from "../utils/intake.utils";
import { logger } from "../lib/logger";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ReplyInput = PromptInput & {
  history: ChatMessage[];
};

export type ReplyResult =
  | { ok: true; value: AIAssistantOutput; intake: Intake }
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
        { event: "reply.output_invalid", reason },
        `Invalid model output for ${input.business.name}: ${reason}`,
      );
      return { ok: false, reason };
    }

    const handedOff = withHumanHandoff(output.data);
    const formatted = withWhatsappFormat(handedOff, workflows.value, input.state);
    const welcomed = withWelcomeMessage(formatted, business.value, workflows.value, input.state);
    const intake = intakeAfterReply(welcomed, workflows.value, input.state);
    const value = withCompletionMessage(welcomed, workflows.value, intake);

    logger.info(
      {
        event: "reply.decided",
        intent: value.primary_intent,
        workflow: value.workflow,
        needsHuman: value.needs_human,
        collectedKeys: value.collected_data.map((d) => d.key),
        overrides: [
          handedOff.needs_human !== output.data.needs_human && "human_handoff",
          formatted.reply !== handedOff.reply && "whatsapp_format",
          welcomed !== formatted && "welcome_message",
          value !== welcomed && "completion_message",
        ].filter(Boolean),
      },
      "Reply decided",
    );

    return { ok: true, value, intake };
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

function withWhatsappFormat(
  output: AIAssistantOutput,
  workflows: PromptWorkflow[],
  { collectedData }: PromptState,
): AIAssistantOutput {
  const fields = workflows.find((w) => w.slug === output.workflow)?.intakeFields ?? [];
  const known = new Set([...Object.keys(collectedData), ...output.collected_data.map((d) => d.key)]);
  const missing = fields.filter((f) => !known.has(f.key)).map((f) => f.label);
  const formatted = fixFieldLines(
    fixBold(fixLineBreaks(output.reply)),
    fields.map((f) => f.label),
  );
  // The model can announce the list of fields and stop before it writes the list.
  const asksForData = output.primary_intent === "intake" && !output.needs_human;
  return { ...output, reply: asksForData ? appendMissingFields(formatted, missing) : formatted };
}

// A request goes on without the welcome, so only a bare greeting gets it.
function withWelcomeMessage(
  output: AIAssistantOutput,
  { welcomeMessage }: PromptBusiness,
  workflows: PromptWorkflow[],
  { isFirstMessage }: PromptState,
): AIAssistantOutput {
  const onlyGreets = isFirstMessage && output.primary_intent === "greeting" && !output.needs_human;
  if (!onlyGreets || !welcomeMessage) return output;

  const options = workflows.flatMap(({ title }) => title ?? []);
  return { ...output, reply: welcomeMessage, options, workflow: null, collected_data: [] };
}

function withCompletionMessage(
  output: AIAssistantOutput,
  workflows: PromptWorkflow[],
  { workflowSlug, complete }: Intake,
): AIAssistantOutput {
  const workflow = workflows.find((w) => w.slug === workflowSlug);
  return complete && workflow ? { ...output, reply: workflow.completionMessage, options: [] } : output;
}
