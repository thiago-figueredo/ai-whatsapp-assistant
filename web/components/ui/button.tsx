import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type * as React from "react";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center gap-2 text-left transition duration-200 active:translate-y-px aria-disabled:cursor-not-allowed aria-disabled:border-off aria-disabled:bg-off aria-disabled:text-soft aria-disabled:hover:border-off aria-disabled:hover:bg-off [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover",
        outline: "border border-edge hover:border-ink hover:bg-panel",
        onPerson: "border border-on-person text-on-person hover:bg-on-person hover:text-person [--ring:var(--on-person)]",
        ghost: "text-soft hover:bg-panel hover:text-ink",
        link: "text-primary underline underline-offset-3 hover:decoration-2",
      },
      size: {
        default: "min-h-11 rounded-full px-5 py-2 font-heading font-medium",
        large: "min-h-14 rounded-full px-9 py-3 font-heading font-semibold",
        icon: "size-11 justify-center rounded-full",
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
