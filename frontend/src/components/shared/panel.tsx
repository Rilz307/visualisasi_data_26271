import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
  className,
  bodyClassName,
  footer,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  footer?: ReactNode;
}) {
  return (
    <Card className={cn("flex flex-col overflow-hidden", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2">
          {Icon ? (
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500">
              <Icon className="h-3.5 w-3.5" />
            </span>
          ) : null}
          <div className="min-w-0">
            <h2 className="truncate text-[13px] font-semibold tracking-tight text-slate-800">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        {action ? <div className="no-print shrink-0">{action}</div> : null}
      </div>
      <div className={cn("flex-1 p-4", bodyClassName)}>{children}</div>
      {footer ? (
        <div className="border-t border-slate-100 px-4 py-2.5 text-[10px] leading-relaxed text-slate-400">
          {footer}
        </div>
      ) : null}
    </Card>
  );
}
