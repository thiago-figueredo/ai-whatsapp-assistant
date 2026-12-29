"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, startTransition, use, useEffect, useRef, useState } from "react";
import { type ChatClient, DailyLimitError } from "@/lib/chat/chat-client";
import { createSampleChatClient } from "@/lib/chat/sample-chat-client";
import type { SuggestedQuestion } from "@/lib/chat/suggested-questions";
import { emptyVisit, loadVisit, saveVisit, type Visit, type VisitChat } from "@/lib/chat/visit";
import { logStep } from "@/lib/log";

export type OutgoingMessage = { id: string; text: string };

type ChatContextValue = {
  client: ChatClient;
  visit: Visit;
  isReady: boolean;
  isLimited: boolean;
  drafts: Record<string, string>;
  setDraft: (chatKey: string, text: string) => void;
  startChat: (text: string, title?: string) => void;
  sendToCurrentChat: (text: string) => void;
  retry: (chatKey: string) => Promise<void>;
  showChat: (chatKey: string | null) => void;
  openRecording: (question: SuggestedQuestion) => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);

export const NEW_CHAT = "new";
export const conversationKey = (id: string | null | undefined) => ["conversation", id];
export const outgoingKey = (chatKey: string) => ["outgoing", chatKey];

export function useChat() {
  const value = use(ChatContext);
  if (!value) throw new Error("useChat needs a ChatProvider");
  return value;
}

const sampleClient = createSampleChatClient(() => sessionStorage);

type Props = { client?: ChatClient; storageKey?: string; startsLimited?: boolean; children: React.ReactNode };

export function ChatProvider({ client = sampleClient, storageKey = "visit", startsLimited = false, children }: Props) {
  const [queryClient] = useState(() => new QueryClient());
  const [visit, setVisit] = useState<Visit>(emptyVisit);
  const [isReady, setIsReady] = useState(false);
  const [isLimited, setIsLimited] = useState(startsLimited);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const conversationIds = useRef(new Map<string, string>());

  useEffect(() => {
    const saved = loadVisit(storageKey);
    for (const chat of saved.chats) conversationIds.current.set(chat.key, chat.conversationId!);
    setVisit(saved);
    setIsReady(true);
    logStep("visit loaded", { chats: saved.chats.length });
  }, [storageKey]);

  useEffect(() => {
    if (isReady) saveVisit(storageKey, visit);
  }, [isReady, storageKey, visit]);

  const addChat = (chat: VisitChat) =>
    startTransition(() => setVisit(({ chats }) => ({ chats: [chat, ...chats], currentKey: chat.key })));

  const readAgain = (id: string) =>
    queryClient.fetchQuery({ queryKey: conversationKey(id), queryFn: () => client.readConversation(id), staleTime: 0 });

  async function getConversationId(chatKey: string) {
    const known = conversationIds.current.get(chatKey);
    if (known) return known;
    const id = await client.startConversation();
    logStep("conversation started", { conversationId: id });
    conversationIds.current.set(chatKey, id);
    setVisit((old) => ({ ...old, chats: old.chats.map((chat) => (chat.key === chatKey ? { ...chat, conversationId: id } : chat)) }));
    return id;
  }

  async function deliver(chatKey: string, message: OutgoingMessage) {
    const id = await getConversationId(chatKey);
    await client.sendMessage(id, message);
    logStep("message sent", { conversationId: id, messageId: message.id, length: message.text.length });
    await readAgain(id);
  }

  function send(chatKey: string, message: OutgoingMessage) {
    queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: outgoingKey(chatKey),
        scope: { id: chatKey },
        gcTime: Infinity,
        mutationFn: (outgoing: OutgoingMessage) => deliver(chatKey, outgoing),
      })
      .execute(message)
      .catch((error: Error) => {
        const isLimit = error instanceof DailyLimitError;
        if (isLimit) setIsLimited(true);
        logStep("message not sent", { messageId: message.id, reason: isLimit ? "daily_limit" : error.message });
      });
  }

  function sendFailedAgain(chatKey: string) {
    const cache = queryClient.getMutationCache();
    const failed = cache.findAll({ mutationKey: outgoingKey(chatKey), status: "error" });
    for (const mutation of failed) {
      const message = mutation.state.variables as OutgoingMessage;
      logStep("message sent again", { messageId: message.id });
      cache.remove(mutation);
      send(chatKey, message);
    }
    return failed.length;
  }

  function startChat(text: string, title = text) {
    const key = crypto.randomUUID();
    logStep("chat opened", { chatKey: key });
    addChat({ key, title, conversationId: null, isRecorded: false });
    send(key, { id: crypto.randomUUID(), text });
  }

  function sendToCurrentChat(text: string) {
    const { currentKey } = visit;
    if (!currentKey) return startChat(text);
    sendFailedAgain(currentKey);
    send(currentKey, { id: crypto.randomUUID(), text });
  }

  async function retry(chatKey: string) {
    if (sendFailedAgain(chatKey)) return;
    const id = conversationIds.current.get(chatKey);
    if (!id) return logStep("retry skipped", { chatKey, reason: "no_conversation" });
    logStep("reply asked again", { conversationId: id });
    try {
      await client.retryReply(id);
      await readAgain(id);
    } catch (error) {
      logStep("retry failed", { conversationId: id, reason: (error as Error).message });
    }
  }

  async function openRecording(question: SuggestedQuestion) {
    try {
      const id = await client.openRecording(question.id);
      const key = crypto.randomUUID();
      conversationIds.current.set(key, id);
      logStep("recording opened", { questionId: question.id });
      addChat({ key, title: question.title, conversationId: id, isRecorded: true });
    } catch (error) {
      logStep("recording not opened", { questionId: question.id, reason: (error as Error).message });
    }
  }

  const value: ChatContextValue = {
    client,
    visit,
    isReady,
    isLimited,
    drafts,
    setDraft: (chatKey, text) => setDrafts((old) => ({ ...old, [chatKey]: text })),
    startChat,
    sendToCurrentChat,
    retry,
    showChat: (chatKey) => setVisit((old) => ({ ...old, currentKey: chatKey })),
    openRecording,
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ChatContext value={value}>{children}</ChatContext>
    </QueryClientProvider>
  );
}
