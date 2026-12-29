"use client";

import { Check, ChevronDown, MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { ReplyStep } from "@/lib/chat/chat-client";
import { DetailsList } from "./details-list";

const steps = {
  understood: { title: "Understood the message", Icon: MessageSquare },
  checked: { title: "Checked with code", Icon: Check },
  sent: { title: "Sent the reply", Icon: Send },
};

const trigger =
  "group/trigger flex min-h-8 max-w-full items-center gap-2 rounded-sm text-left hover:text-ink [&_svg]:size-4 [&_svg]:shrink-0";
const chevron = "transition-transform duration-200 ease-move group-data-[state=closed]/trigger:-rotate-90";

/** Open or closed by the person, until the "Show steps" switch changes. */
function useOpen(initial: boolean, showSteps: boolean) {
  const [isOpen, setIsOpen] = useState(initial);
  const [lastShowSteps, setLastShowSteps] = useState(showSteps);
  if (lastShowSteps !== showSteps) {
    setLastShowSteps(showSteps);
    setIsOpen(initial);
  }
  return [isOpen, setIsOpen] as const;
}

function Step({ step, showSteps }: { step: ReplyStep; showSteps: boolean }) {
  const { title, Icon } = steps[step.name];
  const [isOpen, setIsOpen] = useOpen(showSteps || step.name === "understood", showSteps);
  return (
    <Collapsible asChild open={isOpen} onOpenChange={setIsOpen}>
      <li>
        <CollapsibleTrigger className={`${trigger} text-ink [&_svg]:text-soft`}>
          <Icon aria-hidden />
          <span>
            {title}: {step.result}
          </span>
          <ChevronDown aria-hidden className={chevron} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <DetailsList details={step.details} className="mt-1 mb-2 ml-6 text-sm text-ink" />
        </CollapsibleContent>
      </li>
    </Collapsible>
  );
}

export function ReplySteps({ steps: replySteps, showSteps }: { steps: ReplyStep[]; showSteps: boolean }) {
  const [isOpen, setIsOpen] = useOpen(showSteps, showSteps);
  const sent = replySteps.find(({ name }) => name === "sent");
  return (
    // The message list announces each addition. Opened steps are not new messages.
    <Collapsible open={isOpen} onOpenChange={setIsOpen} aria-live="off" className="w-full text-soft">
      <CollapsibleTrigger className={trigger}>
        <b className="font-medium text-ink">Finished</b>
        <span>{sent?.result}</span>
        <ChevronDown aria-hidden className={chevron} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="mt-1 mb-2 ml-[7px] grid gap-2 border-l border-line py-1 pl-3 wide:pl-6">
          {replySteps.map((step) => (
            <Step key={step.name} step={step} showSteps={showSteps} />
          ))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
