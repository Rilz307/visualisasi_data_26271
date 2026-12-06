"use client";

import type { Data } from "plotly.js";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import type { Metric } from "@/lib/constants";
import type { HeatmapBlock } from "@/lib/schemas";
import { formatPercent, formatRupiah, formatTon, titleCase } from "@/lib/utils";

export function HeatmapChart({
  heatmap,
  metric,
  height = 430,
}: {
  heatmap: HeatmapBlock;
  metric: Metric;
  height?: number;
}) {
  if (heatmap.provinces.length === 0 || heatmap.groups.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500"
        style={{ height }}
      >
        Tidak ada matriks wilayah × komoditas pada filter ini.
      </div>
    );
  }

  const cellMap = new Map(
    heatmap.cells.map((cell) => [`${cell.provinsi}|${cell.kelompok_ikan}`, cell]),
  );
  const z = heatmap.provinces.map((province) =>
    heatmap.groups.map((group) => {
      const cell = cellMap.get(`${province}|${group}`);
      if (!cell) return 0;
      return metric === "volume"
        ? cell.share_row_volume
        : cell.share_row_nilai;
    }),
  );

  const customdata = heatmap.provinces.map((province) =>
    heatmap.groups.map((group) => {
      const cell = cellMap.get(`${province}|${group}`);
      if (!cell) return "Tidak ada data";
      return `Volume ${formatTon(cell.volume_ton)}<br>Nilai ${formatRupiah(
        cell.nilai_rp,
      )}<br>Harga ${cell.harga_per_kg ? formatRupiah(cell.harga_per_kg) : "—"}/kg`;
    }),
  );

  const trace: Data = {
    type: "heatmap",
    x: heatmap.groups.map((group) => titleCase(group)),
    y: heatmap.provinces.map((province) => titleCase(province)),
    z,
    customdata,
    colorscale: [
      [0, "#F8FAFC"],
      [0.15, "#CCFBF1"],
      [0.4, "#5EEAD4"],
      [0.7, "#14B8A6"],
      [1, "#115E59"],
    ],
    zmin: 0,
    zmax: Math.max(0.35, Math.min(1, Math.max(...z.flat(), 0.2))),
    xgap: 1.5,
    ygap: 1.5,
    colorbar: {
      thickness: 8,
      len: 0.75,
      tickfont: { size: 10 },
      title: {
        text: metric === "volume" ? "Pangsa volume" : "Pangsa nilai",
        font: { size: 10 },
        side: "right",
      },
      tickformat: ".0%",
    },
    hovertemplate:
      "<b>%{y}</b> · %{x}<br>%{customdata}<br>Pangsa baris %{z:.1%}<extra></extra>",
  };

  return (
    <PlotlyChart
      height={height}
      data={[trace]}
      layout={{
        margin: { l: 168, r: 88, t: 56, b: 124 },
        xaxis: {
          tickangle: -38,
          tickfont: { size: 11 },
          side: "bottom",
          automargin: true,
        },
        yaxis: {
          autorange: "reversed",
          tickfont: { size: 11 },
          automargin: true,
        },
        annotations: [
          {
            x: 0,
            y: 1.07,
            xref: "paper",
            yref: "paper",
            text:
              metric === "volume"
                ? "Intensitas warna = pangsa volume kelompok dalam provinsi"
                : "Intensitas warna = pangsa nilai kelompok dalam provinsi",
            showarrow: false,
            font: { size: 10, color: "#94A3B8" },
          },
        ],
      }}
    />
  );
}
