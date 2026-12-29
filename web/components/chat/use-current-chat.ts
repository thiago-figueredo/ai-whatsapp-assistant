"use client";

import { useMutationState, useQuery } from "@tanstack/react-query";
import { type ChatMessage, DailyLimitError, nothingCollected } from "@/lib/chat/chat-client";
import { conversationKey, NEW_CHAT, type OutgoingMessage, outgoingKey, useChat } from "./chat-provider";

const READ_EVERY_MS = 1000;

/** Joins the saved conversation with the messages that are still on their way. */
export function useCurrentChat() {
  const { client, visit } = useChat();
  const chat = visit.chats.find(({ key }) => key === visit.currentKey);
  const conversationId = chat?.conversationId;

  const saved = useQuery({
    queryKey: conversationKey(conversationId),
    queryFn: () => client.readConversation(conversationId!),
    enabled: Boolean(conversationId),
    refetchInterval: ({ state }) => (state.data?.reply === "working" ? READ_EVERY_MS : false),
  });
  const outgoing = useMutationState({
    filters: { mutationKey: outgoingKey(chat?.key ?? NEW_CHAT), predicate: ({ state }) => state.status !== "success" },
    select: ({ state }) => ({ message: state.variables as OutgoingMessage, status: state.status, error: state.error }),
  });

  const savedMessages = saved.data?.messages ?? [];
  const isSaved = (id: string) => savedMessages.some((message) => message.id === id);
  const unsaved = outgoing.filter(({ message }) => !isSaved(message.id));
  const messages: ChatMessage[] = [...savedMessages, ...unsaved.map(({ message }) => ({ ...message, author: "visitor" as const }))];

  const hasFailed = unsaved.some(({ status, error }) => status === "error" && !(error instanceof DailyLimitError)) || (saved.isError && !saved.data);
  const isSending = unsaved.some(({ status }) => status === "pending");
  const savedReply = saved.data?.reply ?? "none";
  const reply = isSending ? "working" : hasFailed ? "failed" : savedReply;

  return { chat, messages, reply, state: saved.data?.state ?? nothingCollected };
}
