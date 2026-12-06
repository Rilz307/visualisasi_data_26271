"use client";

import type { Data } from "plotly.js";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import { COLORS, type Metric } from "@/lib/constants";
import { formatNumber, formatRupiah, formatTon, titleCase, truncate } from "@/lib/utils";

export type BarItem = {
  label: string;
  value: number;
  hint?: string;
  color?: string;
};

export function BarChart({
  items,
  metric,
  height = 300,
  color,
  maxBars = 12,
  onClick,
  horizontal = true,
}: {
  items: BarItem[];
  metric: Metric;
  height?: number;
  color?: string;
  maxBars?: number;
  onClick?: (item: BarItem) => void;
  horizontal?: boolean;
}) {
  const sorted = [...items]
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, maxBars);

  if (sorted.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500"
        style={{ height }}
      >
        Tidak ada nilai untuk ditampilkan.
      </div>
    );
  }

  const baseColor = color ?? (metric === "volume" ? COLORS.ocean : COLORS.teal);
  const labels = sorted.map((item) => titleCase(item.label));
  const values = sorted.map((item) => item.value);
  const hints = sorted.map((item) =>
    metric === "volume" ? formatTon(item.value, 1) : formatRupiah(item.value),
  );
  const fullLabels = sorted.map((item) => item.hint ?? item.label);
  const colors = sorted.map((item) => item.color ?? baseColor);

  const trace: Data = {
    type: "bar",
    orientation: horizontal ? "h" : "v",
    x: horizontal ? values : labels,
    y: horizontal ? labels : values,
    marker: {
      color: colors,
      line: { color: "rgba(255,255,255,0.55)", width: 1 },
    },
    text: hints,
    textposition: "outside",
    textfont: { size: 11, color: "#475569" },
    cliponaxis: false,
    customdata: sorted.map((item, index) => [hints[index], fullLabels[index]]),
    hovertemplate: horizontal
      ? "<b>%{customdata[1]}</b><br>%{customdata[0]}<extra></extra>"
      : "<b>%{x}</b><br>%{customdata[0]}<extra></extra>",
  };

  return (
    <PlotlyChart
      height={height}
      data={[trace]}
      layout={{
        margin: horizontal
          ? { l: 132, r: 54, t: 8, b: 24 }
          : { l: 48, r: 12, t: 8, b: 84 },
        xaxis: horizontal
          ? { showgrid: true, zeroline: false, tickfont: { size: 11 } }
          : {
              showgrid: false,
              zeroline: false,
              tickangle: -35,
              tickfont: { size: 11 },
              automargin: true,
            },
        yaxis: horizontal
          ? { showgrid: false, zeroline: false, tickfont: { size: 11 } }
          : { showgrid: true, zeroline: false, tickfont: { size: 11 } },
        bargap: 0.32,
        hovermode: "closest",
        annotations: [],
      }}
      onClick={(event) => {
        if (!onClick) return;
        const point = event.points?.[0];
        if (!point) return;
        const index = point.pointIndex ?? point.curveNumber ?? 0;
        const item = sorted[index];
        if (item) onClick(item);
      }}
    />
  );
}

export function MiniBars({
  items,
  metric,
}: {
  items: { label: string; value: number }[];
  metric: Metric;
}) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="space-y-2.5">
      {items.slice(0, 6).map((item) => (
        <div key={item.label} className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate text-slate-600">{titleCase(item.label)}</span>
            <span className="shrink-0 font-semibold text-slate-800">
              {metric === "volume" ? formatTon(item.value) : formatRupiah(item.value)}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(2, (item.value / max) * 100)}%`,
                background:
                  metric === "volume"
                    ? `linear-gradient(90deg, ${COLORS.ocean}, ${COLORS.teal})`
                    : `linear-gradient(90deg, ${COLORS.teal}, ${COLORS.emerald})`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function formatMetricValue(value: number, metric: Metric): string {
  if (metric === "volume") return formatTon(value);
  return formatRupiah(value);
}

export function formatMetricCompact(value: number, metric: Metric): string {
  if (metric === "volume") return `${formatNumber(value / 1000, 1)} rb ton`;
  return formatRupiah(value);
}

export { truncate };
