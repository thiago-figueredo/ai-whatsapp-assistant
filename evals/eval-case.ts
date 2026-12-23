import type { AIAssistantOutput } from "../schemas/ai-assistant-output.schema";
import type { ChatMessage } from "../services/ai-assistant-reply.service";
import type { CaseLevel } from "./gate";
import type { ExpectedActions } from "./scorers";

export type EvalScorers = {
  actions: ExpectedActions;
  data: Record<string, string>;
  requiredStart?: string;
  requiredReply?: string;
  boldFieldLines?: string[];
  goodAnswer: string;
};

export type EvalCase = {
  id: number;
  level: CaseLevel;
  name: string;
  history: ChatMessage[];
  collectedData: Record<string, string>;
  isFirstMessage: boolean;
  // The language of the reply, when it is not the language of the business.
  language?: string;
  scorers: EvalScorers;
};

type Intent = AIAssistantOutput["primary_intent"];

export const actions = ({
  primaryIntent,
  workflow,
  needsHuman = false,
}: {
  primaryIntent?: Intent[];
  workflow: (string | null)[];
  needsHuman?: boolean;
}): ExpectedActions => ({ primaryIntent, workflow, needsHuman });

export const user = (content: string): ChatMessage => ({ role: "user", content });
export const assistant = (content: string): ChatMessage => ({
  role: "assistant",
  content,
});
