import { createHash } from "node:crypto";
import { buildSystemPrompt, describeState, type PromptInput } from "./generic-ai-assistant.prompt";

const PLACEHOLDERS: PromptInput = {
  business: {
    name: "{business_name}",
    summary: "{business_summary}",
    services: ["{service}"],
    aiAssistant: { language: "{language}", guardrails: ["{guardrail}"] },
    welcomeMessage: null,
  },
  workflows: [
    {
      slug: "{workflow_slug}",
      whenToUse: "{when_to_use}",
      intakeFields: [
        { key: "{field_key}", label: "{field_label}", type: "{field_type}" as "text", example: "{field_example}" },
      ],
      completionMessage: "{completion_message}",
      title: "{workflow_title}",
    },
  ],
  state: { workflowSlug: null, collectedData: {}, isFirstMessage: true },
};

// The state text depends on the conversation, so a change to the later variant must also give a new version.
export function promptTemplate(): string {
  const later = describeState({
    workflowSlug: "{workflow_slug}",
    collectedData: { "{field_key}": "{value}" },
    isFirstMessage: false,
  });
  return `${buildSystemPrompt(PLACEHOLDERS)}
<current_state_on_later_messages>
${later}
</current_state_on_later_messages>
`;
}

export const promptVersion = (template: string) =>
  createHash("sha256").update(template).digest("hex").slice(0, 12);
