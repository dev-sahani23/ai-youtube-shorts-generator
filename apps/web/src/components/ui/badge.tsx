import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils.js";

export const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-red-600 text-white",
        secondary: "border-transparent bg-zinc-800 text-zinc-300",
        destructive: "border-transparent bg-red-900/60 text-red-200 border-red-700",
        outline: "text-zinc-300 border-zinc-700",
        success: "border-emerald-700/60 bg-emerald-950/60 text-emerald-300",
        warning: "border-amber-700/60 bg-amber-950/60 text-amber-300",
        info: "border-sky-700/60 bg-sky-950/60 text-sky-300",
        purple: "border-purple-700/60 bg-purple-950/60 text-purple-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

