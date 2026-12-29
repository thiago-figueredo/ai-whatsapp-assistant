"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const overlay =
  "fixed inset-0 z-50 bg-paper/75 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";

export function DialogContent(props: Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "className">) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className="fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100%-32px)] w-[min(480px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 justify-items-start gap-3 overflow-y-auto rounded-xl border border-line bg-popover p-7 text-popover-foreground duration-200 ease-move data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
        {...props}
      />
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle(props: Omit<React.ComponentProps<typeof DialogPrimitive.Title>, "className">) {
  return <DialogPrimitive.Title className="text-lg" {...props} />;
}

export const DialogDescription = DialogPrimitive.Description;
