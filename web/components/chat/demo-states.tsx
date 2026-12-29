"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { type ChatClient, type ChatMessage, type Conversation, nothingCollected } from "@/lib/chat/chat-client";
import { brokenMugReply } from "@/lib/chat/sample-replies";
import { createSampleChatClient } from "@/lib/chat/sample-chat-client";
import { ChatProvider } from "./chat-provider";
import { DemoChat } from "./demo-chat";

const question: ChatMessage = { id: "question", author: "visitor", text: "How long does standard delivery take?" };
const handover: ChatMessage[] = [
  { id: "ask", author: "visitor", text: "Just pass me to someone, please" },
  { ...brokenMugReply.reply, id: "answer", author: "assistant", text: "No problem. This is one for our team." },
  { id: "card", author: "handover", summary: { Request: "Talk to someone", "Details given": "None", Reason: "Asked for a person twice" } },
];

const conversations: Record<string, Conversation> = {
  working: { messages: [question], reply: "working", state: nothingCollected },
  failed: { messages: [question], reply: "failed", state: nothingCollected },
  handover: { messages: handover, reply: "none", state: { ...nothingCollected, handover: "Yes" } },
};
const names = [...Object.keys(conversations), "limit"];

function openState(name: string) {
  const conversation = conversations[name];
  const storageKey = `visit-state:${name}`;
  const chat = { key: name, title: name, conversationId: name, isRecorded: false };
  sessionStorage.setItem(storageKey, JSON.stringify(conversation ? { chats: [chat], currentKey: name } : null));
  const sample = createSampleChatClient(() => sessionStorage);
  const client: ChatClient = {
    ...sample,
    readConversation: async (id) => conversations[id] ?? sample.readConversation(id),
  };
  return { client, storageKey };
}

function State({ name }: { name: string }) {
  const [state, setState] = useState<ReturnType<typeof openState>>();
  useEffect(() => setState(openState(name)), [name]);
  if (!state) return null;
  return (
    <ChatProvider {...state} startsLimited={name === "limit"}>
      <DemoChat />
    </ChatProvider>
  );
}

export function DemoStates() {
  const name = useSearchParams().get("state");
  if (name && names.includes(name)) return <State key={name} name={name} />;
  return (
    <main className="grid gap-2 p-8">
      <h1 className="text-xl">Chat states</h1>
      {names.map((state) => (
        <Link key={state} href={`?state=${state}`} className="underline">
          {state}
        </Link>
      ))}
    </main>
  );
}
