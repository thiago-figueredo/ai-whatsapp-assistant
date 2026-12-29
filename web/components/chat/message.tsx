import { cn } from "cn";
import type { ChatMessage, ReplyStep } from "@/lib/chat/chat-client";
import { DEMO_BUSINESS } from "@/lib/product";
import { DetailsList } from "./details-list";
import { ReplySteps } from "./reply-steps";

export function VisitorMessage({ text, className }: { text: string; className?: string }) {
  return (
    <p data-author="visitor" className={cn("max-w-[82%] justify-self-end rounded-xl bg-side px-4 py-2 wrap-anywhere whitespace-pre-line", className)}>
      <span className="sr-only">You: </span>
      {text}
    </p>
  );
}

type ReplyProps = { text: string; steps?: ReplyStep[]; showSteps?: boolean; className?: string; children?: React.ReactNode };

export function Reply({ text, steps, showSteps = false, className, children }: ReplyProps) {
  return (
    <div className={cn("grid justify-items-start gap-2", className)}>
      {steps && <ReplySteps steps={steps} showSteps={showSteps} />}
      <p className="max-w-[70ch] wrap-anywhere whitespace-pre-line">
        <span className="sr-only">{DEMO_BUSINESS}: </span>
        {text}
      </p>
      {children}
    </div>
  );
}

export function HandoverCard({ summary, className, children }: { summary: Record<string, string>; className?: string; children?: React.ReactNode }) {
  return (
    <div data-attention className={cn("rounded-lg border border-person-line bg-person-soft p-4", className)}>
      <strong>Handed over to the {DEMO_BUSINESS} team</strong>
      <p>This is a demo, so nobody will reply here. Your team would see this summary:</p>
      <DetailsList details={summary} className="mt-2" />
      {children}
    </div>
  );
}

export type MessageProps = { message: ChatMessage; showSteps: boolean; questions: React.ReactNode; startAgain: React.ReactNode };

export function Message({ message, showSteps, questions, startAgain }: MessageProps) {
  if (message.author === "visitor") return <VisitorMessage text={message.text} className="arrive" />;
  if (message.author === "handover") {
    return (
      <HandoverCard summary={message.summary} className="arrive">
        {startAgain}
      </HandoverCard>
    );
  }
  return (
    <Reply text={message.text} steps={message.steps} showSteps={showSteps} className="arrive">
      {message.offersQuestions && questions}
    </Reply>
  );
}
