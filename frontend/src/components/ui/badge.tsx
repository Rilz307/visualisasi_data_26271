import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-5",
  {
    variants: {
      variant: {
        default: "border-slate-200 bg-slate-50 text-slate-600",
        navy: "border-navy-900/10 bg-navy-950 text-white",
        teal: "border-teal-600/15 bg-teal-50 text-teal-700",
        emerald: "border-emerald-600/15 bg-emerald-50 text-emerald-700",
        amber: "border-amber-500/20 bg-amber-50 text-amber-700",
        rose: "border-rose-500/20 bg-rose-50 text-rose-700",
        sky: "border-sky-500/20 bg-sky-50 text-sky-700",
        outline: "border-slate-300 bg-white text-slate-600",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
