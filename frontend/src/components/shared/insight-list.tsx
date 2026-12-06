import { AlertTriangle, Info, Lightbulb, TrendingUp } from "lucide-react";
import type { Insight } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const TONE_STYLES: Record<
  string,
  { wrap: string; icon: string; Icon: typeof Info }
> = {
  info: {
    wrap: "border-sky-100 bg-sky-50/70",
    icon: "text-sky-600",
    Icon: Info,
  },
  positive: {
    wrap: "border-emerald-100 bg-emerald-50/70",
    icon: "text-emerald-600",
    Icon: TrendingUp,
  },
  warning: {
    wrap: "border-amber-100 bg-amber-50/70",
    icon: "text-amber-600",
    Icon: AlertTriangle,
  },
  neutral: {
    wrap: "border-slate-200 bg-slate-50/70",
    icon: "text-slate-500",
    Icon: Lightbulb,
  },
};

const METRIC_BADGE: Record<string, string> = {
  volume: "Volume",
  nilai: "Nilai",
  price: "Harga",
  both: "Volume & Nilai",
};

export function InsightList({
  insights,
  compact = false,
}: {
  insights: Insight[];
  compact?: boolean;
}) {
  if (insights.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-400">
        Belum ada insight untuk filter ini.
      </p>
    );
  }

  return (
    <div className={cn("space-y-2", compact && "space-y-1.5")}>
      {insights.map((insight) => {
        const style = TONE_STYLES[insight.tone] ?? TONE_STYLES.info;
        const Icon = style.Icon;
        return (
          <div
            key={insight.id}
            className={cn(
              "rounded-lg border p-2.5",
              style.wrap,
              compact && "p-2",
            )}
          >
            <div className="flex items-start gap-2">
              <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", style.icon)} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-[11px] font-semibold leading-4 text-slate-800">
                    {insight.title}
                  </h3>
                  {insight.metric ? (
                    <span className="rounded bg-white/80 px-1 py-px text-[9px] font-medium uppercase tracking-wide text-slate-500">
                      {METRIC_BADGE[insight.metric] ?? insight.metric}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                  {insight.text}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
