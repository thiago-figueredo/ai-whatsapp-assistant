"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { ChatMessage, Conversation } from "@/lib/chat/chat-client";
import { Message } from "./message";
import { ReplyFailed, Working } from "./reply-status";

const SPACE_ABOVE_QUESTION = 24;

type Props = {
  messages: ChatMessage[];
  reply: Conversation["reply"];
  showSteps: boolean;
  questions: React.ReactNode;
  onRetry: () => void;
  onNewChat: () => void;
};

/** The list stays in the page while messages come in, so that a screen reader announces each one. */
export function MessageLog({ messages, reply, showSteps, questions, onRetry, onNewChat }: Props) {
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!list.current || !messages.length) return;
    const question = [...list.current.querySelectorAll<HTMLElement>("[data-author=visitor]")].at(-1);
    const needsAttention = list.current.querySelector("[data-attention]");
    list.current.scrollTop = needsAttention || !question ? list.current.scrollHeight : question.offsetTop - list.current.offsetTop - SPACE_ABOVE_QUESTION;
  }, [messages.length, reply]);

  const lastQuestion = messages.findLast(({ author }) => author === "visitor");
  const startAgain = (
    <Button variant="onPerson" className="mt-4" onClick={onNewChat}>
      Start a new chat
    </Button>
  );

  return (
    <div ref={list} role="log" aria-label="Messages" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 [scrollbar-gutter:stable_both-edges] focus-visible:-outline-offset-3">
      <div className="mx-auto grid w-full max-w-[760px] gap-6">
        {messages.map((message) => (
          <Message key={message.id} message={message} showSteps={showSteps} questions={questions} startAgain={startAgain} />
        ))}
        {reply === "working" && <Working key={lastQuestion?.id} />}
        {reply === "failed" && <ReplyFailed onRetry={onRetry} />}
      </div>
    </div>
  );
}
