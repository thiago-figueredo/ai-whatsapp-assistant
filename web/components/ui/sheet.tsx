"use client";

import { Dialog as SheetPrimitive } from "radix-ui";
import type * as React from "react";

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetTitle = SheetPrimitive.Title;

export function SheetContent(props: Omit<React.ComponentProps<typeof SheetPrimitive.Content>, "className">) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-paper/75 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        aria-describedby={undefined}
        className="fixed inset-y-0 left-0 z-50 flex w-[min(300px,84%)] flex-col border-r border-line bg-side duration-250 ease-move data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left"
        {...props}
      />
    </SheetPrimitive.Portal>
  );
}
