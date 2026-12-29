import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { ChatProvider } from "@/components/chat/chat-provider";
import { DemoChat } from "@/components/chat/demo-chat";
import { type ChatClient, type ChatMessage, type Conversation, nothingCollected } from "@/lib/chat/chat-client";
import { brokenMugReply } from "@/lib/chat/sample-replies";

export const mugReply: ChatMessage = { ...brokenMugReply.reply, id: "reply-1", author: "assistant" };
export const handover: ChatMessage = { id: "handover-1", author: "handover", summary: { Request: "Talk to someone" } };

/** A client that replies only when the test says so. */
export function createFakeClient() {
  const conversation: Conversation = { messages: [], reply: "none", state: nothingCollected };
  const client = {
    isSample: true,
    startConversation: vi.fn<ChatClient["startConversation"]>(async () => "conversation-1"),
    sendMessage: vi.fn<ChatClient["sendMessage"]>(async (_, message) => {
      conversation.messages = [...conversation.messages, { ...message, author: "visitor" }];
      conversation.reply = "working";
    }),
    readConversation: vi.fn<ChatClient["readConversation"]>(async () => ({ ...conversation })),
    retryReply: vi.fn<ChatClient["retryReply"]>(async () => {
      conversation.reply = "working";
    }),
    openRecording: vi.fn<ChatClient["openRecording"]>(async () => {
      conversation.messages = [{ id: "recorded-1", author: "visitor", text: "My mug arrived broken" }, mugReply];
      return "recording-1";
    }),
  };
  const answer = (...messages: ChatMessage[]) => {
    conversation.messages = [...conversation.messages, ...messages];
    conversation.reply = "none";
  };
  const failReply = () => {
    conversation.reply = "failed";
  };
  return { client, answer, failReply };
}

export function renderChat({ startsLimited = false } = {}) {
  const fake = createFakeClient();
  const { unmount } = render(
    <ChatProvider client={fake.client} startsLimited={startsLimited}>
      <DemoChat />
    </ChatProvider>,
  );
  return { ...fake, unmount, user: userEvent.setup() };
}

export const messageBox = () => screen.getByRole("textbox", { name: "Write a message to Cartwell" });
export const sendButton = () => screen.getByRole("button", { name: "Send" });
export const log = () => screen.getByRole("log", { name: "Messages" });
