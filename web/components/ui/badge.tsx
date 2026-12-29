import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

const badgeVariants = cva("w-fit shrink-0 rounded-full border px-2.5 py-px text-sm whitespace-nowrap", {
  variants: {
    variant: {
      default: "border-primary bg-primary text-primary-foreground",
      outline: "border-edge text-soft",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ variant, ...props }: Omit<React.ComponentProps<"span">, "className"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={badgeVariants({ variant })} {...props} />;
}
