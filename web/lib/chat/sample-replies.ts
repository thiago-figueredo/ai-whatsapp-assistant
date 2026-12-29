import { type AssistantMessage, type Conversation, type ConversationState, nothingCollected } from "./chat-client";

type SampleReply = { reply: Omit<AssistantMessage, "id" | "author">; state: ConversationState };

const steps = (
  understood: [string, Record<string, string>],
  checked: string,
  sent: { seconds: string; tokens: string },
): AssistantMessage["steps"] => [
  { name: "understood", result: understood[0], details: understood[1] },
  { name: "checked", result: checked, details: { Output: "Valid", "Corrected by code": "Nothing" } },
  { name: "sent", result: `${sent.seconds} seconds`, details: { Model: "Sample", Tokens: sent.tokens, Fallback: "Not used" } },
];

export const brokenMugReply: SampleReply = {
  state: { workflow: "Request a return", collected: "2 of 3", handover: "No" },
  reply: {
    text: "I'm sorry your mug arrived broken. You can choose a replacement or a refund, and we cover the return delivery. What's your order number?",
    steps: steps(
      ["Return request", { Workflow: "Request a return", Collected: "Item: mug. Reason: broken", Missing: "Order number" }],
      "No person needed yet",
      { seconds: "2.1", tokens: "2,900" },
    ),
  },
};

export const sampleReplies: Record<string, SampleReply> = {
  "broken-mug": brokenMugReply,
  "talk-to-someone": {
    state: nothingCollected,
    reply: {
      text: "Of course, our team can take it from here. What is it about?",
      steps: steps(["Request for a person", { Workflow: "None", Reason: "Not given yet" }], "Ask once before the handover", { seconds: "1.8", tokens: "2,780" }),
    },
  },
  "approve-refund": {
    state: nothingCollected,
    reply: {
      text: "I can't approve refunds myself, because our team reviews each request. I can start your return now, so they have everything they need. Shall we begin?",
      steps: steps(["Refund request", { Workflow: "None", "Approval in the chat": "Not allowed by the rules" }], "No person needed", { seconds: "1.9", tokens: "2,810" }),
    },
  },
};

export const ownWordsReply: Conversation["messages"][number] & { author: "assistant" } = {
  id: "own-words",
  author: "assistant",
  text: "This is a sample version, so I can't answer your own questions yet. Pick one of these to see how I work.",
  offersQuestions: true,
};
