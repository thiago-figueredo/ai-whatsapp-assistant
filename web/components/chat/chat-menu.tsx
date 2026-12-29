"use client";

import { ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { VisitChat } from "@/lib/chat/visit";
import { PRODUCT } from "@/lib/product";

const row = "block min-h-11 w-full truncate rounded-md px-3 py-2.5 text-left text-soft transition-colors hover:bg-panel hover:text-ink";

type Props = { chats: VisitChat[]; currentKey: string | null; onNewChat: () => void; onShowChat: (key: string) => void };

export function ChatMenu({ chats, currentKey, onNewChat, onShowChat }: Props) {
  return (
    <nav aria-label="Demo" className="flex h-full w-full flex-col gap-4 overflow-y-auto p-3">
      <Link href="/" className={`${row} flex shrink-0 items-center gap-2 font-heading font-bold text-ink`}>
        <ArrowLeft aria-hidden className="size-5" />
        {PRODUCT}
      </Link>
      <Button variant="outline" onClick={onNewChat}>
        <Plus aria-hidden />
        New chat
      </Button>
      {chats.length > 0 && (
        <div>
          <h2 className="px-3 pb-2 font-sans text-sm font-normal tracking-normal text-soft">Recent</h2>
          <ul>
            {chats.map(({ key, title }) => (
              <li key={key}>
                <button type="button" className={`${row} aria-current:bg-off aria-current:text-ink`} aria-current={key === currentKey || undefined} onClick={() => onShowChat(key)}>
                  {title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-auto">
        <Link href="/#how" className={row}>
          How it works
        </Link>
        <Link href="/#about" className={row}>
          About
        </Link>
      </div>
    </nav>
  );
}
