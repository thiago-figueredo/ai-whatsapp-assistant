"use client";

import { cn } from "cn";
import { PanelLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PrivacyLine } from "@/components/privacy-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import type { ConversationState } from "@/lib/chat/chat-client";
import type { SuggestedQuestion } from "@/lib/chat/suggested-questions";
import { DEMO_BUSINESS } from "@/lib/product";
import { ChatMenu } from "./chat-menu";
import { NEW_CHAT, useChat } from "./chat-provider";
import { Composer } from "./composer";
import { MessageLog } from "./message-log";
import { SuggestedQuestions } from "./suggested-questions";
import { useCurrentChat } from "./use-current-chat";
import { useShowSteps } from "./use-show-steps";

const isPhone = () => matchMedia("(width < 56.3125rem)").matches;

export function DemoChat() {
  const { client, visit, isReady, isLimited, drafts, setDraft, startChat, sendToCurrentChat, retry, showChat, openRecording } = useChat();
  const { chat, messages, reply, state } = useCurrentChat();
  const [showSteps, setShowSteps] = useShowSteps();
  const [isMenuOpen, setIsMenuOpen] = useState(true);
  const [isPhoneMenuOpen, setIsPhoneMenuOpen] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const draftKey = chat?.key ?? NEW_CHAT;
  const isRecorded = chat?.isRecorded ?? false;
  const canWrite = !isLimited && !isRecorded;

  // On a phone, the focus would open the keyboard over the page.
  const focusBox = () => {
    if (!isPhone()) box.current?.focus();
  };
  useEffect(() => {
    if (isReady && !isPhone()) box.current?.focus();
  }, [isReady]);

  const send = (text: string) => {
    setDraft(draftKey, "");
    sendToCurrentChat(text);
  };
  const choose = (question: SuggestedQuestion) => {
    if (!canWrite) return void openRecording(question);
    startChat(question.text, question.title);
    focusBox();
  };
  const show = (key: string | null) => {
    showChat(key);
    setIsPhoneMenuOpen(false);
    focusBox();
  };

  const menu = <ChatMenu chats={visit.chats} currentKey={visit.currentKey} onNewChat={() => show(null)} onShowChat={show} />;
  const ChatName = chat ? "h1" : "p";
  const questions = <SuggestedQuestions onChoose={choose} />;

  return (
    <div className={cn("grid h-dvh grid-cols-[minmax(0,1fr)]", isMenuOpen && "wide:grid-cols-[264px_minmax(0,1fr)]")}>
      {isMenuOpen && <div className="min-h-0 border-r border-line bg-side max-wide:hidden">{menu}</div>}
      <main className="flex min-h-0 min-w-0 flex-col">
        <header className="flex items-center gap-2 py-2 pr-4 pl-2">
          <Button variant="ghost" size="icon" className="max-wide:hidden" aria-label="Menu" aria-expanded={isMenuOpen} onClick={() => setIsMenuOpen(!isMenuOpen)}>
            <PanelLeft aria-hidden />
          </Button>
          <Sheet open={isPhoneMenuOpen} onOpenChange={setIsPhoneMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="wide:hidden" aria-label="Menu">
                <PanelLeft aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetTitle className="sr-only">Menu</SheetTitle>
              {menu}
            </SheetContent>
          </Sheet>
          <div className="flex min-w-0 gap-2 max-wide:flex-col max-wide:gap-1 wide:items-center">
            <ChatName className="truncate font-heading text-base leading-normal font-bold tracking-[-0.01em]">{DEMO_BUSINESS} Support</ChatName>
            <div className="flex gap-2">
              <Badge variant="outline">Demo</Badge>
              {client.isSample && <Badge>Sample</Badge>}
              {isRecorded && <Badge>Recorded</Badge>}
            </div>
          </div>
          <div className="ml-auto">
            <Switch checked={showSteps} onCheckedChange={setShowSteps} aria-label="Show steps">
              <span className="max-wide:hidden">Show steps</span>
              <span className="wide:hidden">Steps</span>
            </Switch>
          </div>
        </header>
        {showSteps && <StateLine state={state} />}
        {chat && (
          <MessageLog
            key={chat.key}
            messages={messages}
            reply={isLimited && reply !== "working" ? "none" : reply}
            showSteps={showSteps}
            questions={questions}
            onRetry={() => retry(chat.key)}
            onNewChat={() => show(null)}
          />
        )}
        {isReady && (
          <div className={chat ? "px-4 pb-3" : "grid flex-1 content-center overflow-y-auto px-4 pt-6 pb-24"}>
            <div className={cn("mx-auto grid w-full max-w-[760px]", chat ? "gap-2" : "gap-4")}>
              {!chat && (
                <div className="mb-2 grid gap-4">
                  <h1 className="text-xl wide:text-2xl">Hi, how can we help?</h1>
                  <p className="text-soft">{DEMO_BUSINESS}'s AI assistant can help with delivery, returns and refunds.</p>
                </div>
              )}
              {canWrite ? (
                <Composer ref={box} draft={drafts[draftKey] ?? ""} onDraftChange={(text) => setDraft(draftKey, text)} onSend={send} />
              ) : (
                <LimitNote>{questions}</LimitNote>
              )}
              {!chat && canWrite && questions}
              <PrivacyLine className={chat && "text-center"} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function StateLine({ state }: { state: ConversationState }) {
  const values = { Workflow: state.workflow, Collected: state.collected, Handover: state.handover };
  return (
    <div className="arrive flex flex-wrap gap-x-6 gap-y-1 border-y px-6 py-2 text-sm">
      {Object.entries(values).map(([name, value]) => (
        <div key={name}>
          <span className="text-soft">{name}:</span> {value}
        </div>
      ))}
    </div>
  );
}

function LimitNote({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="grid gap-3 rounded-xl border border-line bg-panel p-5">
      <div>
        <strong>You've reached today's demo limit</strong>
        <p>Live chat is back tomorrow. Until then, explore a recorded conversation.</p>
      </div>
      {children}
    </div>
  );
}
