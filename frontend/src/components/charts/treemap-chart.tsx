"use client";

import type { Data } from "plotly.js";
import { PlotlyChart } from "@/components/charts/plotly-chart";
import type { Metric } from "@/lib/constants";
import type { TreemapNode } from "@/lib/schemas";
import { formatPercent, formatRupiah, formatTon, titleCase } from "@/lib/utils";

const GROUP_COLORS = [
  "#0F766E",
  "#0E7490",
  "#1D4ED8",
  "#7C3AED",
  "#B45309",
  "#BE123C",
  "#15803D",
  "#475569",
];

export function TreemapChart({
  nodes,
  metric,
  height = 380,
  onClick,
}: {
  nodes: TreemapNode[];
  metric: Metric;
  height?: number;
  onClick?: (node: TreemapNode) => void;
}) {
  const usable = nodes.filter(
    (node) => (metric === "volume" ? node.volume_ton : node.nilai_rp) > 0,
  );
  if (usable.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-500"
        style={{ height }}
      >
        Tidak ada komoditas pada filter ini.
      </div>
    );
  }

  const groupIds = usable
    .filter((node) => node.level === 1)
    .map((node) => node.id);
  const colorFor = (node: TreemapNode) => {
    if (node.level === 1) {
      const index = Math.max(0, groupIds.indexOf(node.id));
      return GROUP_COLORS[index % GROUP_COLORS.length];
    }
    return "#5EEAD4";
  };

  const shareOf = (node: TreemapNode) =>
    metric === "volume" ? node.share_volume : node.share_nilai;
  const valueText = (node: TreemapNode) =>
    metric === "volume"
      ? `${formatPercent(node.share_volume)} · ${formatTon(node.volume_ton)}`
      : `${formatPercent(node.share_nilai)} · ${formatRupiah(node.nilai_rp)}`;
  const LABEL_THRESHOLD = 0.006;

  const trace: Data = {
    type: "treemap",
    ids: usable.map((node) => node.id),
    labels: usable.map((node) => titleCase(node.label)),
    parents: usable.map((node) => node.parent),
    values: usable.map((node) =>
      metric === "volume" ? node.volume_ton : node.nilai_rp,
    ),
    branchvalues: "total",
    // Label hanya untuk petak yang cukup besar agar treemap tidak penuh teks
    // bertumpuk. Petak kecil tetap terbaca lewat tooltip.
    text: usable.map((node) =>
      shareOf(node) >= LABEL_THRESHOLD
        ? `<b>${titleCase(node.label)}</b><br>${valueText(node)}`
        : "",
    ),
    textinfo: "text",
    textfont: { size: 12, color: "#FFFFFF" },
    marker: {
      colors: usable.map(colorFor),
      line: { color: "rgba(255,255,255,0.65)", width: 1.5 },
      pad: { t: 2, l: 2, r: 2, b: 2 },
    },
    customdata: usable.map((node) => [
      formatTon(node.volume_ton),
      formatRupiah(node.nilai_rp),
      node.harga_per_kg ? formatRupiah(node.harga_per_kg) : "—",
    ]),
    hovertemplate:
      "<b>%{label}</b><br>Volume %{customdata[0]}<br>Nilai %{customdata[1]}<br>Harga %{customdata[2]}/kg<extra></extra>",
    tiling: { pad: 2 },
    pathbar: { visible: false },
  };

  return (
    <PlotlyChart
      height={height}
      data={[trace]}
      layout={{ margin: { l: 0, r: 0, t: 0, b: 0 } }}
      onClick={(event) => {
        if (!onClick) return;
        const point = event.points?.[0];
        const id = (point as unknown as { id?: string } | undefined)?.id;
        const node = usable.find((item) => item.id === id);
        if (node) onClick(node);
      }}
    />
  );
}
