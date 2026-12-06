import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  trend,
  trendLabel,
  tone = "navy",
  loading = false,
}: {
  label: string;
  value: string;
  sublabel?: string;
  icon?: LucideIcon;
  trend?: number | null;
  trendLabel?: string;
  tone?: "navy" | "teal" | "amber" | "ocean" | "emerald";
  loading?: boolean;
}) {
  const toneStyles: Record<string, { ring: string; icon: string; bar: string }> = {
    navy: {
      ring: "text-navy-950 bg-slate-100",
      icon: "text-navy-950",
      bar: "from-navy-950 to-ocean-600",
    },
    teal: {
      ring: "text-teal-700 bg-teal-50",
      icon: "text-teal-700",
      bar: "from-teal-600 to-emerald-500",
    },
    amber: {
      ring: "text-amber-700 bg-amber-50",
      icon: "text-amber-700",
      bar: "from-amber-500 to-orange-500",
    },
    ocean: {
      ring: "text-sky-700 bg-sky-50",
      icon: "text-sky-700",
      bar: "from-ocean-600 to-teal-500",
    },
    emerald: {
      ring: "text-emerald-700 bg-emerald-50",
      icon: "text-emerald-700",
      bar: "from-emerald-600 to-teal-500",
    },
  };
  const styles = toneStyles[tone];
  const trendPositive = (trend ?? 0) >= 0;
  const TrendIcon = trend === null || trend === undefined ? Minus : trendPositive ? ArrowUpRight : ArrowDownRight;

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="skeleton h-3 w-24 rounded" />
        <div className="skeleton mt-3 h-6 w-32 rounded" />
        <div className="skeleton mt-3 h-2.5 w-36 rounded" />
      </div>
    );
  }

  return (
    <div className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_4px_16px_rgba(15,23,42,0.07)]">
      <div className={cn("absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r", styles.bar)} />
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          {label}
        </p>
        {Icon ? (
          <span
            className={cn(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
              styles.ring,
            )}
          >
            <Icon className={cn("h-3.5 w-3.5", styles.icon)} />
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[22px] font-semibold leading-tight tracking-tight text-slate-900">
        {value}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        {trend !== undefined ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold",
              trend === null
                ? "bg-slate-100 text-slate-500"
                : trendPositive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-600",
            )}
          >
            <TrendIcon className="h-3 w-3" />
            {trend === null || trend === undefined
              ? "n/a"
              : `${trend > 0 ? "+" : ""}${(trend * 100).toFixed(1)}%`}
          </span>
        ) : null}
        {trendLabel ? (
          <span className="text-[10px] text-slate-400">{trendLabel}</span>
        ) : null}
        {sublabel ? (
          <span className="truncate text-[10px] text-slate-500">{sublabel}</span>
        ) : null}
      </div>
    </div>
  );
}
