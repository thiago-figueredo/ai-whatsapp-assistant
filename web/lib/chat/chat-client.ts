export type VisitorMessage = { id: string; author: "visitor"; text: string };

export type ReplyStep = {
  name: "understood" | "checked" | "sent";
  result: string;
  details: Record<string, string>;
};

export type AssistantMessage = {
  id: string;
  author: "assistant";
  text: string;
  /** Absent when the system has no saved details about the reply. */
  steps?: ReplyStep[];
  offersQuestions?: boolean;
};

export type HandoverMessage = { id: string; author: "handover"; summary: Record<string, string> };

export type ChatMessage = VisitorMessage | AssistantMessage | HandoverMessage;

export type ConversationState = { workflow: string; collected: string; handover: string };
export const nothingCollected: ConversationState = { workflow: "None", collected: "Nothing", handover: "No" };

export type Conversation = {
  messages: ChatMessage[];
  reply: "none" | "working" | "failed";
  state: ConversationState;
};

export class DailyLimitError extends Error {
  constructor() {
    super("The daily limit of the demo is reached");
    this.name = "DailyLimitError";
  }
}

/**
 * The page never gets a reply from sendMessage. It reads the conversation again until the reply is there,
 * because the worker answers later, and one reply can answer several messages.
 */
export interface ChatClient {
  readonly isSample: boolean;
  startConversation(): Promise<string>;
  /** Sending the same message id twice saves the message once, so a retry is safe. */
  sendMessage(conversationId: string, message: { id: string; text: string }): Promise<void>;
  readConversation(conversationId: string): Promise<Conversation>;
  retryReply(conversationId: string): Promise<void>;
  openRecording(questionId: string): Promise<string>;
}
