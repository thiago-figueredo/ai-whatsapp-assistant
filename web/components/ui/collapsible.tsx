"use client";

import { Collapsible as CollapsiblePrimitive } from "radix-ui";
import type * as React from "react";

export const Collapsible = CollapsiblePrimitive.Root;
export const CollapsibleTrigger = CollapsiblePrimitive.Trigger;

export function CollapsibleContent(props: Omit<React.ComponentProps<typeof CollapsiblePrimitive.Content>, "className">) {
  return (
    <CollapsiblePrimitive.Content
      data-slot="collapsible-content"
      className="overflow-hidden data-open:animate-collapsible-down data-closed:animate-collapsible-up"
      {...props}
    />
  );
}
