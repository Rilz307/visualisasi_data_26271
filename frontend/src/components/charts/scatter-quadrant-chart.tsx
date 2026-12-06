"use client";

import type { Data, Shape } from "plotly.js";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import { COLORS, QUADRANT_META, type Metric } from "@/lib/constants";
import type { ScatterPoint } from "@/lib/schemas";
import { formatPercent, formatRupiah, formatTon, titleCase } from "@/lib/utils";

export function ScatterQuadrantChart({
  points,
  medians,
  metric,
  logScale = true,
  height = 420,
  onSelect,
}: {
  points: ScatterPoint[];
  medians: { volume_ton?: number; nilai_rp?: number };
  metric: Metric;
  logScale?: boolean;
  height?: number;
  onSelect?: (point: ScatterPoint) => void;
}) {
  const usable = points.filter(
    (point) => point.volume_ton > 0 && point.nilai_rp > 0,
  );
  if (usable.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500"
        style={{ height }}
      >
        Tidak ada unit pada filter ini.
      </div>
    );
  }

  const quadrantGroups = Object.keys(QUADRANT_META).map((quadrant) => ({
    quadrant,
    points: usable.filter((point) => point.quadrant === quadrant),
  }));

  const color = (key: string) =>
    QUADRANT_META[key]?.color ?? COLORS.slate;

  const traces: Data[] = quadrantGroups
    .filter((group) => group.points.length > 0)
    .map((group) => ({
      type: "scattergl",
      mode: "markers",
      name: QUADRANT_META[group.quadrant]?.short ?? group.quadrant,
      x: group.points.map((point) => point.volume_ton),
      y: group.points.map((point) => point.nilai_rp),
      marker: {
        size: group.points.map((point) =>
          Math.max(6, Math.min(24, 6 + Math.sqrt(point.share_volume) * 80)),
        ),
        color: color(group.quadrant),
        opacity: 0.78,
        line: { color: "#FFFFFF", width: 0.8 },
      },
      customdata: group.points.map((point) => [
        point.label,
        formatTon(point.volume_ton),
        formatRupiah(point.nilai_rp),
        point.harga_per_kg ? formatRupiah(point.harga_per_kg) : "—",
        formatPercent(point.share_volume),
        formatPercent(point.share_nilai),
      ]),
      hovertemplate:
        "<b>%{customdata[0]}</b><br>Volume %{customdata[1]} (%{customdata[4]})<br>Nilai %{customdata[2]} (%{customdata[5]})<br>Harga %{customdata[3]}/kg<extra></extra>",
    }));

  const medianVolume = medians.volume_ton ?? 0;
  const medianValue = medians.nilai_rp ?? 0;

  const shapes: Partial<Shape>[] = [];
  if (medianVolume > 0) {
    shapes.push({
      type: "line",
      xref: "x",
      yref: "paper",
      x0: medianVolume,
      x1: medianVolume,
      y0: 0,
      y1: 1,
      line: { color: "#94A3B8", width: 1, dash: "dash" },
    });
  }
  if (medianValue > 0) {
    shapes.push({
      type: "line",
      xref: "paper",
      yref: "y",
      x0: 0,
      x1: 1,
      y0: medianValue,
      y1: medianValue,
      line: { color: "#94A3B8", width: 1, dash: "dash" },
    });
  }

  const xTitle = "Volume (Ton)";
  const yTitle = "Nilai Ekonomi (Rp)";

  return (
    <PlotlyChart
      height={height}
      data={traces}
      layout={{
        margin: { l: 80, r: 20, t: 18, b: 64 },
        xaxis: {
          title: { text: xTitle, font: { size: 11, color: "#64748B" } },
          type: logScale ? "log" : "linear",
          gridcolor: "#F1F5F9",
          zeroline: false,
          tickfont: { size: 11 },
          ...(logScale
            ? {
                tickvals: [1e2, 1e3, 1e4, 1e5, 1e6, 1e7],
                ticktext: ["100", "1 rb", "10 rb", "100 rb", "1 jt", "10 jt"],
              }
            : {}),
        },
        yaxis: {
          title: { text: yTitle, font: { size: 11, color: "#64748B" } },
          type: logScale ? "log" : "linear",
          gridcolor: "#F1F5F9",
          zeroline: false,
          tickfont: { size: 11 },
          separatethousands: true,
          ...(logScale
            ? {
                tickvals: [1e9, 1e10, 1e11, 1e12, 1e13, 1e14],
                ticktext: [
                  "Rp1 M",
                  "Rp10 M",
                  "Rp100 M",
                  "Rp1 T",
                  "Rp10 T",
                  "Rp100 T",
                ],
              }
            : {}),
        },
        hovermode: "closest",
        shapes,
        legend: {
          orientation: "h",
          y: -0.2,
          x: 0,
          font: { size: 11 },
        },
        annotations: [
          {
            x: medianVolume,
            y: 1.02,
            xref: "x",
            yref: "paper",
            text: "median volume",
            showarrow: false,
            font: { size: 10, color: "#94A3B8" },
          },
          {
            x: 1.01,
            y: medianValue,
            xref: "paper",
            yref: "y",
            text: "median nilai",
            showarrow: false,
            textangle: -90,
            font: { size: 10, color: "#94A3B8" },
          },
        ],
      }}
      onClick={(event) => {
        if (!onSelect) return;
        const point = event.points?.[0];
        const label = point?.customdata as unknown as string[] | undefined;
        const match = usable.find((item) => item.label === label?.[0]);
        if (match) onSelect(match);
      }}
    />
  );
}
