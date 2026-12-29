import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type * as React from "react";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center gap-2 text-left transition active:translate-y-px aria-disabled:cursor-not-allowed aria-disabled:border-off aria-disabled:bg-off aria-disabled:text-soft aria-disabled:hover:border-off aria-disabled:hover:bg-off [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover",
        outline: "border border-soft bg-paper hover:border-ink hover:bg-side",
        ghost: "hover:bg-side",
        link: "text-primary underline underline-offset-3 hover:decoration-2",
      },
      size: {
        default: "min-h-11 rounded-md px-4 py-2",
        icon: "size-11 justify-center rounded-md",
        text: "py-1",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" {...(asChild ? {} : { type: "button" as const })} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
