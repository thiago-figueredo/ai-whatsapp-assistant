"use client";

import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";

/** The label is part of the button, so that the full area can be pressed. */
export function Switch({ children, ...props }: Omit<React.ComponentProps<typeof SwitchPrimitive.Root>, "className">) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className="group/switch inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 hover:bg-panel"
      {...props}
    >
      {children}
      <span className="h-6 w-10 rounded-full bg-edge p-[3px] transition-colors group-data-checked/switch:bg-primary">
        <SwitchPrimitive.Thumb className="block size-[18px] rounded-full bg-paper transition-transform duration-200 ease-move data-checked:translate-x-4" />
      </span>
    </SwitchPrimitive.Root>
  );
}
