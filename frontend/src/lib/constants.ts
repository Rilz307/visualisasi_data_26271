import {
  BarChart3,
  Boxes,
  Fish,
  LayoutDashboard,
  Map,
  ScatterChart,
  Table2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type Metric = "volume" | "nilai";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "/api";

export const METRIC_LABEL: Record<Metric, string> = {
  volume: "Volume (Ton)",
  nilai: "Nilai (Rp)",
};

export const METRIC_SHORT: Record<Metric, string> = {
  volume: "Volume",
  nilai: "Nilai",
};

export const COLORS = {
  navy: "#0F172A",
  navySoft: "#1E3A8A",
  ocean: "#0EA5E9",
  oceanSoft: "#BAE6FD",
  teal: "#0D9488",
  tealSoft: "#99F6E4",
  emerald: "#10B981",
  amber: "#F59E0B",
  amberSoft: "#FDE68A",
  rose: "#E11D48",
  violet: "#7C3AED",
  slate: "#64748B",
  slateSoft: "#CBD5E1",
  grid: "#E2E8F0",
  muted: "#94A3B8",
};

export const SECTOR_COLORS: Record<string, string> = {
  "Tangkap Laut": "#0EA5E9",
  "Tangkap Perairan Darat": "#7C3AED",
  "Budi Daya Pembesaran": "#10B981",
  Tangkap: "#0EA5E9",
  Budidaya: "#10B981",
};

export const MATRA_COLORS: Record<string, string> = {
  Laut: "#0EA5E9",
  Payau: "#F59E0B",
  Tawar: "#10B981",
};

export const CATEGORICAL_COLORS = [
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#7C3AED",
  "#E11D48",
  "#0D9488",
  "#6366F1",
  "#F97316",
  "#14B8A6",
  "#8B5CF6",
  "#84CC16",
  "#06B6D4",
  "#D946EF",
  "#EF4444",
  "#22C55E",
  "#EAB308",
  "#3B82F6",
  "#EC4899",
];

export const QUADRANT_META: Record<
  string,
  { label: string; short: string; color: string; description: string }
> = {
  high_volume_high_value: {
    label: "High Volume – High Value",
    short: "Bintang Utama",
    color: "#059669",
    description: "Volume besar dan nilai ekonomi besar. Prioritas investasi dan hilirisasi.",
  },
  low_volume_high_value: {
    label: "Low Volume – High Value",
    short: "Premium",
    color: "#D97706",
    description: "Volume kecil tetapi nilai tinggi. Komoditas premium / margin tinggi.",
  },
  high_volume_low_value: {
    label: "High Volume – Low Value",
    short: "Massal",
    color: "#0284C7",
    description: "Volume besar tetapi nilai rendah. Bahan baku / perlu hilirisasi.",
  },
  low_volume_low_value: {
    label: "Low Volume – Low Value",
    short: "Niche",
    color: "#64748B",
    description: "Skala kecil dan nilai kecil. Perlu strategi khusus atau konsolidasi.",
  },
};

export const NAV_ITEMS: {
  href: string;
  label: string;
  short: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    href: "/",
    label: "Executive Overview",
    short: "Overview",
    description: "Ringkasan performa produksi dan nilai ekonomi perikanan nasional.",
    icon: LayoutDashboard,
  },
  {
    href: "/sub-sector",
    label: "Sub-Sektor & Struktur",
    short: "Sub-Sektor",
    description: "Struktur tangkap vs budidaya, matra, efisiensi, dan tren historis.",
    icon: BarChart3,
  },
  {
    href: "/commodities",
    label: "Intelijen Komoditas",
    short: "Komoditas",
    description: "Hierarki kelompok–jenis ikan, ranking volume vs nilai, dan harga.",
    icon: Fish,
  },
  {
    href: "/regional",
    label: "Performa Wilayah",
    short: "Wilayah",
    description: "Peta, ranking provinsi/kabupaten, drill-down, dan ketimpangan.",
    icon: Map,
  },
  {
    href: "/deep-dive",
    label: "Volume vs Nilai",
    short: "Deep-Dive",
    description: "Kuadran strategis, heatmap spesialisasi, dan outlier harga.",
    icon: ScatterChart,
  },
  {
    href: "/explorer",
    label: "Data Explorer & Audit",
    short: "Explorer",
    description: "Eksplorasi baris data, ekspor CSV, dan transparansi pembersihan.",
    icon: Table2,
  },
];

export const PAGE_META: Record<string, { title: string; eyebrow: string; icon: LucideIcon }> = {
  "/": { title: "Executive Overview", eyebrow: "Command Center", icon: LayoutDashboard },
  "/sub-sector": { title: "Sub-Sektor & Struktur Produksi", eyebrow: "Production Structure", icon: Boxes },
  "/commodities": { title: "Intelijen Komoditas", eyebrow: "Commodity Intelligence", icon: Fish },
  "/regional": { title: "Performa Wilayah & Drill-Down", eyebrow: "Regional Intelligence", icon: Map },
  "/deep-dive": { title: "Volume vs Nilai Ekonomi", eyebrow: "Strategic Quadrant", icon: ScatterChart },
  "/explorer": { title: "Data Explorer & Quality Audit", eyebrow: "Data Transparency", icon: Table2 },
};

export const PLOTLY_CONFIG = {
  displayModeBar: false,
  responsive: true,
  displaylogo: false,
  scrollZoom: false,
  doubleClick: "reset+autosize" as const,
};

export const CHART_FONT = {
  family:
    '"Inter Variable", ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  size: 12,
  color: "#475569",
};
