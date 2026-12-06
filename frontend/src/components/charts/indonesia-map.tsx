"use client";

import { useMemo, useRef, useState } from "react";
import useSWR from "swr";
import type { Metric } from "@/lib/constants";
import type { MapProvince } from "@/lib/schemas";
import {
  formatPercent,
  formatRupiah,
  formatTon,
  titleCase,
} from "@/lib/utils";

type GeoFeature = {
  type: string;
  properties: Record<string, unknown>;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
};

type GeoJson = {
  type: string;
  features: GeoFeature[];
};

async function fetchGeo(url: string): Promise<GeoJson> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GeoJSON gagal dimuat (HTTP ${response.status})`);
  return (await response.json()) as GeoJson;
}

const COLOR_STOPS: Array<[number, string]> = [
  [0, "#F0FDFA"],
  [0.18, "#CCFBF1"],
  [0.42, "#5EEAD4"],
  [0.7, "#14B8A6"],
  [1, "#115E59"],
];

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function colorAt(t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  for (let index = 1; index < COLOR_STOPS.length; index += 1) {
    const [stop, color] = COLOR_STOPS[index];
    const [prevStop, prevColor] = COLOR_STOPS[index - 1];
    if (clamped <= stop) {
      const local = stop === prevStop ? 0 : (clamped - prevStop) / (stop - prevStop);
      const from = hexToRgb(prevColor);
      const to = hexToRgb(color);
      const mixed = from.map((channel, channelIndex) =>
        Math.round(channel + (to[channelIndex] - channel) * local),
      );
      return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
    }
  }
  return COLOR_STOPS[COLOR_STOPS.length - 1][1];
}

function mercatorY(latitude: number): number {
  const radians = (latitude * Math.PI) / 180;
  return (Math.log(Math.tan(Math.PI / 4 + radians / 2)) * 180) / Math.PI;
}

export function IndonesiaMap({
  map,
  metric,
  onSelectProvince,
  height = 380,
  selectedProvince,
}: {
  map: MapProvince[];
  metric: Metric;
  onSelectProvince?: (province: string) => void;
  height?: number;
  selectedProvince?: string | null;
}) {
  const { data: geojson, error } = useSWR<GeoJson>(
    "/geo/indonesia-38-provinces.geojson",
    fetchGeo,
    { revalidateOnFocus: false, dedupingInterval: 300000, shouldRetryOnError: false },
  );
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{
    provinsi: string;
    x: number;
    y: number;
  } | null>(null);

  const valueOf = (row: MapProvince) =>
    metric === "volume" ? row.volume_ton : row.nilai_rp;
  const rows = useMemo(
    () => new Map(map.map((row) => [row.provinsi, row])),
    [map],
  );
  const positive = map.filter((row) => valueOf(row) > 0);
  const logs = positive.map((row) => Math.log10(valueOf(row)));
  const zmin = logs.length ? Math.floor(Math.min(...logs) * 10) / 10 : 0;
  const zmax = logs.length ? Math.ceil(Math.max(...logs) * 10) / 10 : 1;

  const projected = useMemo(() => {
    if (!geojson) return null;
    const project = ([longitude, latitude]: number[]) =>
      [longitude, mercatorY(latitude)] as [number, number];

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    const eachRing = (geometry: GeoFeature["geometry"], callback: (ring: number[][]) => void) => {
      if (geometry.type === "Polygon") {
        (geometry.coordinates as number[][][]).forEach(callback);
      } else {
        (geometry.coordinates as number[][][][]).forEach((polygon) =>
          polygon.forEach(callback),
        );
      }
    };

    geojson.features.forEach((feature) => {
      eachRing(feature.geometry, (ring) => {
        ring.forEach((coordinate) => {
          const [x, y] = project(coordinate);
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        });
      });
    });

    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const padding = Math.max(spanX, spanY) * 0.025;
    const width = 1000;
    const heightUnits = (width * (spanY + padding * 2)) / (spanX + padding * 2);

    const scaleX = width / (spanX + padding * 2);
    const scaleY = heightUnits / (spanY + padding * 2);

    const pathFor = (ring: number[][]) =>
      ring
        .map((coordinate, index) => {
          const [x, y] = project(coordinate);
          const px = (x - minX + padding) * scaleX;
          const py = (maxY - y + padding) * scaleY;
          return `${index === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
        })
        .join("") + "Z";

    const paths = geojson.features.map((feature) => {
      const name = String(feature.properties.name ?? "");
      const parts: string[] = [];
      eachRing(feature.geometry, (ring) => parts.push(pathFor(ring)));
      return { name, d: parts.join(" ") };
    });

    return { width, height: heightUnits, paths };
  }, [geojson]);

  if (error) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50/60 text-center text-xs text-rose-600"
        style={{ height }}
      >
        <span className="font-semibold">Peta tidak dapat dimuat</span>
        <span className="text-[11px] text-rose-500">{error.message}</span>
      </div>
    );
  }

  if (!geojson || !projected) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-slate-100 bg-slate-50/70 text-xs text-slate-400"
        style={{ height }}
      >
        Memuat batas wilayah 38 provinsi…
      </div>
    );
  }

  if (map.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-xs text-slate-400"
        style={{ height }}
      >
        Tidak ada data wilayah pada filter ini.
      </div>
    );
  }

  const tickValues =
    metric === "volume"
      ? [4, 5, 6]
      : [11, 12, 13];
  const tickLabels =
    metric === "volume"
      ? ["10 rb ton", "100 rb ton", "1 jt ton"]
      : ["Rp100 M", "Rp1 T", "Rp10 T"];

  const hoverRow = hover ? rows.get(hover.provinsi) : null;

  const positionTip = (event: React.MouseEvent<SVGPathElement>) => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({
      provinsi: event.currentTarget.dataset.provinsi ?? "",
      x: Math.min(Math.max(event.clientX - rect.left, 96), rect.width - 96),
      y: Math.max(event.clientY - rect.top, 84),
    });
  };

  return (
    <div ref={wrapperRef} className="relative flex items-center justify-center" style={{ height }}>
      <svg
        viewBox={`0 0 ${projected.width} ${projected.height}`}
        className="h-full w-full"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Peta choropleth produksi perikanan 38 provinsi"
      >
        {projected.paths.map((path) => {
          const row = rows.get(path.name);
          const selected = selectedProvince === path.name;
          const value = row ? valueOf(row) : 0;
          const t =
            value > 0 && zmax > zmin
              ? (Math.log10(value) - zmin) / (zmax - zmin)
              : 0;
          return (
            <path
              key={path.name}
              d={path.d}
              data-provinsi={path.name}
              fill={row ? colorAt(t) : "#E2E8F0"}
              stroke={selected ? "#0F172A" : "#FFFFFF"}
              strokeWidth={selected ? 2.4 : 0.8}
              vectorEffect="non-scaling-stroke"
              fillRule="evenodd"
              className={
                row && onSelectProvince
                  ? "cursor-pointer transition-[filter] hover:brightness-110"
                  : undefined
              }
              onMouseMove={row ? positionTip : undefined}
              onMouseLeave={() => setHover(null)}
              onClick={() => {
                if (row && onSelectProvince) onSelectProvince(path.name);
              }}
            />
          );
        })}
      </svg>

      {hover && hoverRow ? (
        <div
          className="pointer-events-none absolute z-20 w-52 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-700 bg-navy-950/95 px-2.5 py-2 text-[10px] leading-relaxed text-white shadow-xl"
          style={{ left: hover.x, top: hover.y }}
        >
          <p className="text-[11px] font-semibold">{titleCase(hover.provinsi)}</p>
          <p className="mt-0.5 text-slate-300">
            Volume {formatTon(hoverRow.volume_ton)} ·{" "}
            {formatPercent(hoverRow.share_volume)}
          </p>
          <p className="text-slate-300">Nilai {formatRupiah(hoverRow.nilai_rp)}</p>
          <p className="text-slate-300">
            Harga{" "}
            {hoverRow.harga_per_kg
              ? `${formatRupiah(hoverRow.harga_per_kg)}/kg`
              : "—"}
          </p>
          <p className="mt-0.5 text-slate-400">
            Utama: {titleCase(hoverRow.top_komoditas || "—")}
          </p>
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center gap-1">
        <div className="flex items-center gap-2 rounded-full bg-white/85 px-2 py-1 text-[9px] text-slate-500 shadow-sm ring-1 ring-slate-200/70 backdrop-blur-sm">
          <span>{metric === "volume" ? "Volume (Ton)" : "Nilai (Rp)"}</span>
          <span className="h-1.5 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${COLOR_STOPS.map(([stop, color]) => `${color} ${stop * 100}%`).join(", ")})` }} />
          <span>skala log</span>
        </div>
        <div className="flex w-56 justify-between text-[8px] text-slate-400">
          {tickValues.map((value, index) => (
            <span key={value}>{tickLabels[index]}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
