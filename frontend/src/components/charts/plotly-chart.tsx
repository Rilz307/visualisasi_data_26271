"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type {
  Config,
  Data,
  Layout,
  PlotMouseEvent,
  PlotRelayoutEvent,
} from "plotly.js";
import { ChartSkeleton } from "@/components/ui/skeleton";
import { CHART_FONT, PLOTLY_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";

type PlotComponentProps = {
  data: Data[];
  layout: Partial<Layout>;
  config: Partial<Config>;
  style?: CSSProperties;
  useResizeHandler?: boolean;
  className?: string;
  onClick?: (event: Readonly<PlotMouseEvent>) => void;
  onRelayout?: (event: Readonly<PlotRelayoutEvent>) => void;
};

const Plot = dynamic(
  async () => {
    const [factoryModule, plotlyModule] = await Promise.all([
      import("react-plotly.js/factory"),
      import("plotly.js-dist-min"),
    ]);
    const createPlotlyComponent = factoryModule.default;
    const Plotly =
      (plotlyModule as unknown as { default?: unknown }).default ?? plotlyModule;
    return createPlotlyComponent(Plotly as never);
  },
  {
    ssr: false,
    loading: () => <ChartSkeleton height={300} />,
  },
) as unknown as React.ComponentType<PlotComponentProps>;

export type PlotlyChartProps = {
  data: Data[];
  layout?: Partial<Layout>;
  config?: Partial<Config>;
  height?: number;
  className?: string;
  onClick?: (event: Readonly<PlotMouseEvent>) => void;
  onRelayout?: (event: Readonly<PlotRelayoutEvent>) => void;
};

const BASE_LAYOUT: Partial<Layout> = {
  autosize: true,
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: CHART_FONT,
  margin: { l: 52, r: 16, t: 12, b: 42 },
  hovermode: "closest",
  hoverlabel: {
    bgcolor: "#0F172A",
    bordercolor: "#0F172A",
    font: { ...CHART_FONT, color: "#FFFFFF", size: 11 },
    align: "left",
  },
  colorway: [
    "#0EA5E9",
    "#10B981",
    "#F59E0B",
    "#7C3AED",
    "#E11D48",
    "#0D9488",
    "#6366F1",
    "#F97316",
  ],
  xaxis: {
    gridcolor: "#E2E8F0",
    zerolinecolor: "#CBD5E1",
    linecolor: "#E2E8F0",
    tickfont: { ...CHART_FONT },
    automargin: true,
  },
  yaxis: {
    gridcolor: "#E2E8F0",
    zerolinecolor: "#CBD5E1",
    linecolor: "#E2E8F0",
    tickfont: { ...CHART_FONT },
    automargin: true,
  },
  legend: {
    orientation: "h",
    y: -0.18,
    x: 0,
    font: { ...CHART_FONT, size: 10 },
  },
};

export function PlotlyChart({
  data,
  layout,
  config,
  height = 300,
  className,
  onClick,
  onRelayout,
}: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);

  // Plotly mengukur ukuran saat mount. Di dalam CSS grid, lebar panel bisa
  // belum final pada render pertama (terutama peta), sehingga subplot geo
  // sempat terkunci persegi. Ukur container lalu mount ulang pada lebar final.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const measure = () => {
      const next = Math.round(element.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className={cn("w-full", className)} style={{ height }}>
      {width === null ? (
        <ChartSkeleton height={height} />
      ) : (
        <Plot
          key={width}
          data={data}
          layout={{
            ...BASE_LAYOUT,
            ...layout,
            width,
            height,
            font: { ...CHART_FONT, ...(layout?.font ?? {}) },
            margin: { ...(BASE_LAYOUT.margin ?? {}), ...(layout?.margin ?? {}) },
          }}
          config={{ ...PLOTLY_CONFIG, ...config }}
          style={{ width: "100%", height }}
          useResizeHandler
          onClick={onClick}
          onRelayout={onRelayout}
        />
      )}
    </div>
  );
}
