"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { NEW_CHAT, useChat } from "@/components/chat/chat-provider";
import { Composer } from "@/components/chat/composer";
import { SuggestedQuestions } from "@/components/chat/suggested-questions";
import { useStartDemo } from "./use-start-demo";

export function AskBox() {
  const { drafts, setDraft } = useChat();
  const startDemo = useStartDemo();
  const router = useRouter();
  useEffect(() => router.prefetch("/demo"), [router]);

  return (
    <>
      <Composer
        isLarge
        placeholder="Ask about a delivery or a return"
        draft={drafts[NEW_CHAT] ?? ""}
        onDraftChange={(text) => setDraft(NEW_CHAT, text)}
        onSend={(text) => {
          setDraft(NEW_CHAT, "");
          startDemo(text);
        }}
      />
      <SuggestedQuestions onChoose={({ text, title }) => startDemo(text, { title })} />
    </>
  );
}
