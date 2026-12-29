import { cn } from "cn";
import type { ChatMessage, ReplyStep } from "@/lib/chat/chat-client";
import { DEMO_BUSINESS } from "@/lib/product";
import { DetailsList } from "./details-list";
import { ReplySteps } from "./reply-steps";

const DEMO_NOTE = "This is a demo, so nobody will reply here. Your team would see this summary:";

export function VisitorMessage({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  return (
    <p data-author="visitor" style={style} className={cn("max-w-[82%] justify-self-end rounded-lg rounded-br-sm bg-ink px-4 py-2.5 text-paper wrap-anywhere whitespace-pre-line", className)}>
      <span className="sr-only">You: </span>
      {text}
    </p>
  );
}

type ReplyProps = { text: string; steps?: ReplyStep[]; showSteps?: boolean; className?: string; style?: React.CSSProperties; children?: React.ReactNode };

export function Reply({ text, steps, showSteps = false, className, style, children }: ReplyProps) {
  return (
    <div style={style} className={cn("grid justify-items-start gap-2", className)}>
      {steps && <ReplySteps steps={steps} showSteps={showSteps} />}
      <p className="max-w-[70ch] wrap-anywhere whitespace-pre-line">
        <span className="sr-only">{DEMO_BUSINESS}: </span>
        {text}
      </p>
      {children}
    </div>
  );
}

type HandoverProps = { summary: Record<string, string>; note?: string; className?: string; style?: React.CSSProperties; children?: React.ReactNode };

export function HandoverCard({ summary, note = DEMO_NOTE, className, style, children }: HandoverProps) {
  return (
    <div data-attention style={style} className={cn("rounded-lg bg-person p-5 text-on-person", className)}>
      <strong className="font-heading text-lg leading-tight tracking-[-0.02em]">Handed over to the {DEMO_BUSINESS} team</strong>
      <p className="mt-1">{note}</p>
      <DetailsList details={summary} className="mt-3 border-t border-on-person/25 pt-3 [--soft:var(--on-person-soft)]" />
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
