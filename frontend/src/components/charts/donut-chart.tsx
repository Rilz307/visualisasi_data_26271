"use client";

import type { Data } from "plotly.js";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import { COLORS, type Metric } from "@/lib/constants";
import { formatPercent, formatRupiah, formatTon, titleCase } from "@/lib/utils";

export type DonutItem = {
  label: string;
  value: number;
  share: number;
  color?: string;
};

export function DonutChart({
  items,
  metric,
  height = 270,
  centerLabel = "Total",
  centerValue,
  colors = [COLORS.ocean, COLORS.emerald, COLORS.amber, COLORS.violet, COLORS.rose],
  onClick,
}: {
  items: DonutItem[];
  metric: Metric;
  height?: number;
  centerLabel?: string;
  centerValue?: string;
  colors?: string[];
  onClick?: (item: DonutItem) => void;
}) {
  const filtered = items.filter((item) => item.value > 0);
  if (filtered.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500"
        style={{ height }}
      >
        Tidak ada komposisi untuk filter ini.
      </div>
    );
  }

  const total = filtered.reduce((sum, item) => sum + item.value, 0);
  const markerColors = filtered.map(
    (item, index) => item.color ?? colors[index % colors.length],
  );

  const trace: Data = {
    type: "pie",
    hole: 0.64,
    labels: filtered.map((item) => titleCase(item.label)),
    values: filtered.map((item) => item.value),
    marker: {
      colors: markerColors,
      line: { color: "#FFFFFF", width: 2 },
    },
    textinfo: "percent",
    textfont: { size: 12, color: "#FFFFFF" },
    insidetextorientation: "horizontal",
    sort: false,
    customdata: filtered.map((item) => [
      metric === "volume" ? formatTon(item.value) : formatRupiah(item.value),
      formatPercent(item.share),
    ]),
    hovertemplate:
      "<b>%{label}</b><br>%{customdata[0]} · %{customdata[1]}<extra></extra>",
  };

  const computedCenter =
    centerValue ??
    (metric === "volume" ? formatTon(total) : formatRupiah(total));

  return (
    <PlotlyChart
      height={height}
      data={[trace]}
      layout={{
        margin: { l: 8, r: 8, t: 8, b: 8 },
        showlegend: true,
        legend: {
          orientation: "v",
          x: 1.02,
          y: 0.5,
          xanchor: "left",
          yanchor: "middle",
          font: { size: 12 },
        },
        annotations: [
          {
            text: `<span style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.08em">${centerLabel}</span><br><span style="font-size:14px;font-weight:600;color:#0F172A">${computedCenter}</span>`,
            showarrow: false,
            x: 0.5,
            y: 0.5,
            xref: "paper",
            yref: "paper",
            align: "center",
          },
        ],
      }}
      onClick={(event) => {
        if (!onClick) return;
        const point = event.points?.[0];
        const index = point?.pointIndex ?? 0;
        const item = filtered[index];
        if (item) onClick(item);
      }}
    />
  );
}
