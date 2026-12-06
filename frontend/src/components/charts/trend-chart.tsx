"use client";

import type { Data } from "plotly.js";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import { COLORS, SECTOR_COLORS, type Metric } from "@/lib/constants";
import type { CoverageYear, TrendRow, TrendTotal } from "@/lib/schemas";
import { formatRupiah, formatTon, titleCase } from "@/lib/utils";

const SERIES_FALLBACK = [
  COLORS.ocean,
  COLORS.violet,
  COLORS.emerald,
  COLORS.amber,
  COLORS.rose,
];

export function TrendChart({
  rows,
  totals,
  coverage,
  metric,
  height = 320,
  showTotal = true,
}: {
  rows: TrendRow[];
  totals: TrendTotal[];
  coverage: CoverageYear[];
  metric: Metric;
  height?: number;
  showTotal?: boolean;
}) {
  const sectors = Array.from(new Set(rows.map((row) => row.jenis_usaha)));
  const years = Array.from(new Set(totals.map((row) => row.tahun))).sort(
    (a, b) => a - b,
  );

  if (years.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500"
        style={{ height }}
      >
        Tidak ada data tren historis untuk filter ini.
      </div>
    );
  }

  const traces: Data[] = sectors.map((sector, index) => {
    const series = years.map((year) => {
      const row = rows.find(
        (item) => item.tahun === year && item.jenis_usaha === sector,
      );
      if (!row) return null;
      return metric === "volume" ? row.volume_ton : row.nilai_rp;
    });
    return {
      type: "scatter",
      mode: "lines+markers",
      name: titleCase(sector),
      x: years,
      y: series,
      connectgaps: false,
      line: {
        width: 2.2,
        color: SECTOR_COLORS[sector] ?? SERIES_FALLBACK[index % SERIES_FALLBACK.length],
      },
      marker: { size: 5.5, line: { color: "#FFFFFF", width: 1 } },
      customdata: series.map((value) =>
        value === null
          ? "—"
          : metric === "volume"
            ? formatTon(value)
            : formatRupiah(value),
      ),
      hovertemplate: "<b>%{fullData.name}</b> · %{x}<br>%{customdata}<extra></extra>",
    };
  });

  const totalTrace: Data | null = showTotal
    ? {
        type: "scatter",
        mode: "lines",
        name: "Total",
        x: years,
        y: totals.map((row) => (metric === "volume" ? row.volume_ton : row.nilai_rp)),
        line: { width: 1.6, color: COLORS.navy, dash: "dot" },
        marker: { size: 3 },
        customdata: totals.map((row) =>
          metric === "volume" ? formatTon(row.volume_ton) : formatRupiah(row.nilai_rp),
        ),
        hovertemplate: "<b>Total</b> · %{x}<br>%{customdata}<extra></extra>",
      }
    : null;

  const incomplete = new Set(
    coverage.filter((item) => !item.complete).map((item) => item.tahun),
  );

  return (
    <PlotlyChart
      height={height}
      data={totalTrace ? [...traces, totalTrace] : traces}
      layout={{
        margin: { l: 64, r: 16, t: 18, b: 60 },
        xaxis: {
          type: "linear",
          tickmode: "array",
          tickvals: years,
          ticktext: years.map((year) => String(year)),
          gridcolor: "#F1F5F9",
          zeroline: false,
          dtick: 1,
        },
        yaxis: {
          gridcolor: "#F1F5F9",
          zeroline: false,
          tickfont: { size: 11 },
          separatethousands: true,
        },
        hovermode: "x unified",
        legend: {
          orientation: "h",
          y: -0.2,
          x: 0,
          font: { size: 11 },
        },
        shapes: Array.from(incomplete).map((year) => ({
          type: "line",
          xref: "x",
          yref: "paper",
          x0: year,
          x1: year,
          y0: 0,
          y1: 1,
          line: { color: "#F59E0B", width: 1, dash: "dot" },
        })),
        annotations: Array.from(incomplete).map((year) => ({
          x: year,
          y: 1.02,
          xref: "x",
          yref: "paper",
          text: `${year} parsial`,
          showarrow: false,
          font: { size: 10, color: "#B45309" },
          bgcolor: "rgba(255,251,235,0.9)",
        })),
      }}
    />
  );
}
