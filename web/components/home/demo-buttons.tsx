"use client";

import Link from "next/link";
import { useChat } from "@/components/chat/chat-provider";
import { SHOW_STEPS_HASH } from "@/components/chat/use-show-steps";
import { Button } from "@/components/ui/button";
import { suggestedQuestions } from "@/lib/chat/suggested-questions";
import { useStartDemo } from "./use-start-demo";

export function NewChatLink({ children, ...props }: Omit<React.ComponentProps<typeof Link>, "href" | "onClick">) {
  const { showChat } = useChat();
  return (
    <Link href="/demo" onClick={() => showChat(null)} {...props}>
      {children}
    </Link>
  );
}

export function SeeStepsButton() {
  const startDemo = useStartDemo();
  const [{ text, title }] = suggestedQuestions;
  return <Button onClick={() => startDemo(text, { title, path: `/demo${SHOW_STEPS_HASH}` })}>See it in the demo</Button>;
}
