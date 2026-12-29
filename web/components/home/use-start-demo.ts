"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { useChat } from "@/components/chat/chat-provider";

export function useStartDemo() {
  const router = useRouter();
  const { startChat } = useChat();
  return (text: string, { title, path = "/demo" }: { title?: string; path?: string } = {}) =>
    startTransition(() => {
      startChat(text, title);
      router.push(path);
    });
}
