"use client";

import { cn } from "cn";
import { ArrowUp } from "lucide-react";
import { type Ref, useRef, ViewTransition } from "react";
import { Button } from "@/components/ui/button";
import { logStep } from "@/lib/log";
import { DEMO_BUSINESS } from "@/lib/product";

export const MAX_LENGTH = 500;
const SHOW_COUNT_FROM = 400;

type Props = {
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: (text: string) => void;
  placeholder?: string;
  isLarge?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

export function Composer({ draft, onDraftChange, onSend, placeholder = "Write a message", isLarge = false, ref }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const isTooLong = draft.length > MAX_LENGTH;

  function submit() {
    const text = draft.trim();
    if (text && !isTooLong) return onSend(text);
    logStep("message rejected", { reason: isTooLong ? "too_long" : "empty", length: draft.length });
    form.current?.querySelector("textarea")?.focus();
  }

  return (
    <ViewTransition name="composer" default="none" share="composer-move" update="composer-move">
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className={cn(
          "grid w-full grid-cols-[1fr_auto] items-end gap-x-2 rounded-xl border border-soft bg-paper p-2 text-ink transition-colors focus-within:border-ring focus-within:outline-2 focus-within:outline-ring",
          isTooLong && "border-2 border-error p-[7px] focus-within:border-error",
        )}
      >
        <textarea
          ref={ref}
          rows={1}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
          aria-label={`Write a message to ${DEMO_BUSINESS}`}
          aria-invalid={isTooLong}
          placeholder={placeholder}
          className={cn(
            "field-sizing-content max-h-42 min-h-11 w-full min-w-0 resize-none px-3 py-2.5 outline-0 [scrollbar-width:thin] placeholder:text-soft placeholder:opacity-100",
            isLarge && "min-h-19 wide:text-lg wide:leading-[1.4]",
          )}
        />
        <Button type="submit" size="icon" className="rounded-lg" aria-label="Send" aria-disabled={isTooLong}>
          <ArrowUp aria-hidden />
        </Button>
        <p className={cn("col-span-full flex justify-between gap-3 px-3 text-sm text-soft", isTooLong && "text-error", draft.length >= SHOW_COUNT_FROM && "pt-1")}>
          <span role="status">{isTooLong && "Your message is too long. Shorten it to send."}</span>
          {draft.length >= SHOW_COUNT_FROM && (
            <b className="whitespace-nowrap tabular-nums">
              {draft.length} of {MAX_LENGTH}
            </b>
          )}
        </p>
      </form>
    </ViewTransition>
  );
}
