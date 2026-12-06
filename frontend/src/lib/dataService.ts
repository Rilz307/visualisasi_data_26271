/**
 * Server-side analytics engine for the KKP fisheries dashboard.
 *
 * The original implementation lived in FastAPI + Pandas. This module is a
 * dependency-free TypeScript port that reads the bundled JSON dataset
 * (`src/data/kkp/*.json`) and reproduces the exact response contracts of the
 * seven former routers: overview, regional, commodities, sub-sector, deep-dive,
 * explorer, and metadata.
 *
 * Every number is derived from the cleaned KKP dataset. No sample, random, or
 * fallback values are generated.
 */

import y2017 from "@/data/kkp/2017.json";
import y2018 from "@/data/kkp/2018.json";
import y2019 from "@/data/kkp/2019.json";
import y2020 from "@/data/kkp/2020.json";
import y2021 from "@/data/kkp/2021.json";
import y2022 from "@/data/kkp/2022.json";
import y2023 from "@/data/kkp/2023.json";
import y2024 from "@/data/kkp/2024.json";
import y2025 from "@/data/kkp/2025.json";
import auditData from "@/data/audit.json";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export const STRING_COLUMNS = [
  "provinsi",
  "kabupaten_kota",
  "jenis_usaha",
  "sub_sector",
  "matra",
  "wpp",
  "jenis_pembesaran",
  "jenis_perairan",
  "kelompok_ikan",
  "jenis_ikan",
  "komoditas",
] as const;

export type StringColumn = (typeof STRING_COLUMNS)[number];

export type KayRow = {
  tahun: number;
  volume_ton: number;
  nilai_rp: number;
  row_count: number;
  harga_per_kg: number | null;
} & { [key in StringColumn]: string };

export type AggRow = {
  [key: string]: any;
  volume_ton: number;
  nilai_rp: number;
  rows: number;
  harga_per_kg: number | null;
  share_volume: number;
  share_nilai: number;
};

export interface FilterSpec {
  tahun: number | null;
  provinsi: string[];
  kabupaten: string[];
  jenis_usaha: string[];
  sub_sector: string[];
  matra: string[];
  kelompok: string[];
  jenis_ikan: string[];
}

export interface RawFilterInput {
  tahun?: string | null;
  provinsi?: string | null;
  kabupaten?: string | null;
  jenis_usaha?: string | null;
  sub_sector?: string | null;
  matra?: string | null;
  kelompok?: string | null;
  jenis_ikan?: string | null;
}

interface DatasetFile {
  tahun: number;
  columns: StringColumn[];
  dimensions: Record<string, string[]>;
  rows: Array<Array<string | number>>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SECTOR_ORDER = [
  "Tangkap Laut",
  "Tangkap Perairan Darat",
  "Budi Daya Pembesaran",
];
const MATRA_ORDER = ["Laut", "Payau", "Tawar"];

const EXPLORER_COLUMNS: Array<{ key: keyof KayRow; label: string; type: string }> = [
  { key: "tahun", label: "Tahun", type: "number" },
  { key: "provinsi", label: "Provinsi", type: "text" },
  { key: "kabupaten_kota", label: "Kabupaten/Kota", type: "text" },
  { key: "jenis_usaha", label: "Jenis Usaha", type: "text" },
  { key: "sub_sector", label: "Sub-sektor", type: "text" },
  { key: "matra", label: "Matra", type: "text" },
  { key: "wpp", label: "WPP", type: "text" },
  { key: "jenis_pembesaran", label: "Jenis Pembesaran", type: "text" },
  { key: "jenis_perairan", label: "Jenis Perairan", type: "text" },
  { key: "kelompok_ikan", label: "Kelompok Ikan", type: "text" },
  { key: "jenis_ikan", label: "Jenis Ikan", type: "text" },
  { key: "komoditas", label: "Komoditas", type: "text" },
  { key: "volume_ton", label: "Volume (Ton)", type: "number" },
  { key: "nilai_rp", label: "Nilai (Rp)", type: "number" },
  { key: "harga_per_kg", label: "Rp/kg", type: "number" },
];

const SORTABLE = new Set<string>(EXPLORER_COLUMNS.map((column) => column.key as string));
const SEARCHABLE: StringColumn[] = [
  "provinsi",
  "kabupaten_kota",
  "jenis_usaha",
  "sub_sector",
  "matra",
  "wpp",
  "jenis_pembesaran",
  "jenis_perairan",
  "kelompok_ikan",
  "jenis_ikan",
  "komoditas",
];

const PROVINCES_38 = [
  "ACEH",
  "BALI",
  "BANTEN",
  "BENGKULU",
  "DAERAH ISTIMEWA YOGYAKARTA",
  "DKI JAKARTA",
  "GORONTALO",
  "JAMBI",
  "JAWA BARAT",
  "JAWA TENGAH",
  "JAWA TIMUR",
  "KALIMANTAN BARAT",
  "KALIMANTAN SELATAN",
  "KALIMANTAN TENGAH",
  "KALIMANTAN TIMUR",
  "KALIMANTAN UTARA",
  "KEPULAUAN BANGKA BELITUNG",
  "KEPULAUAN RIAU",
  "LAMPUNG",
  "MALUKU",
  "MALUKU UTARA",
  "NUSA TENGGARA BARAT",
  "NUSA TENGGARA TIMUR",
  "PAPUA",
  "PAPUA BARAT",
  "PAPUA BARAT DAYA",
  "PAPUA PEGUNUNGAN",
  "PAPUA SELATAN",
  "PAPUA TENGAH",
  "RIAU",
  "SULAWESI BARAT",
  "SULAWESI SELATAN",
  "SULAWESI TENGAH",
  "SULAWESI TENGGARA",
  "SULAWESI UTARA",
  "SUMATERA BARAT",
  "SUMATERA SELATAN",
  "SUMATERA UTARA",
];

const PROVINCE_SET = new Set(PROVINCES_38);
const PROVINCE_ALIASES: Record<string, string> = {
  "DI YOGYAKARTA": "DAERAH ISTIMEWA YOGYAKARTA",
  YOGYAKARTA: "DAERAH ISTIMEWA YOGYAKARTA",
  DIY: "DAERAH ISTIMEWA YOGYAKARTA",
  "KEP BANGKA BELITUNG": "KEPULAUAN BANGKA BELITUNG",
  "BANGKA BELITUNG": "KEPULAUAN BANGKA BELITUNG",
  "JAKARTA RAYA": "DKI JAKARTA",
  "DKI JAKARTA RAYA": "DKI JAKARTA",
  "NANGGROE ACEH DARUSSALAM": "ACEH",
  "NANGGROE ACEH DARUSALAM": "ACEH",
  "ACEH DARUSSALAM": "ACEH",
  "PAPUA BARAT DAYA": "PAPUA BARAT DAYA",
};

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 500;
const CACHE_SIZE = 256;
const PRICE_MIN_VOLUME_SHARE = 0.0005;
const PRICE_MIN_VOLUME_ABS = 1.0;

const APP_VERSION = "1.0.0";

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

let cachedRows: KayRow[] | null = null;
let cachedAudit: Record<string, any> | null = null;
let cachedLookups: Record<string, Map<string, string>> | null = null;
const resultCache = new Map<string, unknown>();

const DATASET_FILES = [
  y2017,
  y2018,
  y2019,
  y2020,
  y2021,
  y2022,
  y2023,
  y2024,
  y2025,
] as unknown as DatasetFile[];

function loadDataset(): KayRow[] {
  if (cachedRows) return cachedRows;

  const rows: KayRow[] = [];
  for (const payload of DATASET_FILES) {
    const columns = payload.columns;
    const dimensions = payload.dimensions;
    const dimCount = columns.length;
    for (const raw of payload.rows) {
      const row = { tahun: payload.tahun } as KayRow;
      for (let index = 0; index < dimCount; index += 1) {
        const column = columns[index];
        const values = dimensions[column] ?? [];
        row[column] = values[Number(raw[index])] ?? "";
      }
      row.volume_ton = Number(raw[dimCount] ?? 0);
      row.nilai_rp = Number(raw[dimCount + 1] ?? 0);
      row.row_count = Number(raw[dimCount + 2] ?? 0);
      row.harga_per_kg =
        row.volume_ton > 0 ? row.nilai_rp / (row.volume_ton * 1000) : null;
      rows.push(row);
    }
  }

  cachedRows = rows;
  buildLookups();
  return rows;
}

function loadAudit(): Record<string, any> {
  if (!cachedAudit) {
    cachedAudit = auditData as Record<string, any>;
  }
  return cachedAudit;
}

function buildLookups(): void {
  if (!cachedRows) return;
  const lookups: Record<string, Map<string, string>> = {};
  for (const column of STRING_COLUMNS) {
    const map = new Map<string, string>();
    for (const row of cachedRows) {
      const value = String(row[column] ?? "").trim();
      if (value) map.set(value.toUpperCase(), String(row[column]));
    }
    lookups[column] = map;
  }
  cachedLookups = lookups;
}

function lookups(): Record<string, Map<string, string>> {
  if (!cachedLookups) {
    loadDataset();
    buildLookups();
  }
  return cachedLookups ?? {};
}

function cached<T>(key: string, build: () => T): T {
  if (resultCache.has(key)) return resultCache.get(key) as T;
  const value = build();
  resultCache.set(key, value);
  if (resultCache.size > CACHE_SIZE) {
    const first = resultCache.keys().next().value;
    if (first !== undefined) resultCache.delete(first);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Numeric + formatting helpers
// ---------------------------------------------------------------------------

function finite(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  if (Number.isNaN(number) || !Number.isFinite(number)) return null;
  return number;
}

function round(value: unknown, digits = 4): number {
  const number = finite(value);
  if (number === null) return 0;
  const factor = 10 ** digits;
  return Math.round((number + Number.EPSILON) * factor) / factor;
}

function safePrice(volume: number, value: number): number | null {
  if (!volume || volume <= 0) return null;
  return value / (volume * 1000);
}

function safeShare(part: number, total: number): number {
  if (!total) return 0;
  return part / total;
}

function integer(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function fmtNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

function fmtTon(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${fmtNumber(value / 1_000_000, 2)} juta ton`;
  if (Math.abs(value) >= 1_000) return `${fmtNumber(value / 1_000, 1)} ribu ton`;
  return `${fmtNumber(value, 0)} ton`;
}

function fmtRupiah(value: number): string {
  if (Math.abs(value) >= 1_000_000_000_000) return `Rp ${fmtNumber(value / 1_000_000_000_000, 2)} T`;
  if (Math.abs(value) >= 1_000_000_000) return `Rp ${fmtNumber(value / 1_000_000_000, 2)} M`;
  if (Math.abs(value) >= 1_000_000) return `Rp ${fmtNumber(value / 1_000_000, 1)} Jt`;
  return `Rp ${fmtNumber(value, 0)}`;
}

function fmtPercent(value: number, digits = 1): string {
  return `${fmtNumber(value * 100, digits)}%`;
}

function fmtPrice(value: number | null): string {
  if (value === null) return "n/a";
  return `Rp ${fmtNumber(value, 0)}/kg`;
}

/** Mimics Python's str.title() closely enough for insight labels. */
function pyTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[^a-z])([a-z])/g, (_match, prefix: string, letter: string) =>
      `${prefix}${letter.toUpperCase()}`,
    );
}

function labelProvince(name: string): string {
  return pyTitle(name.replace("DAERAH ISTIMEWA YOGYAKARTA", "DI Yogyakarta"));
}

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/\ufeff/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function provinceKey(name: string): string {
  return normalizeText(name).replace(/[^A-Z ]/g, "").trim();
}

export function normalizeProvince(value: unknown): string {
  const raw = normalizeText(value);
  if (!raw) return "";
  const key = provinceKey(raw);
  if (key in PROVINCE_ALIASES) return PROVINCE_ALIASES[key];
  if (PROVINCE_SET.has(key)) return key;
  for (const province of PROVINCES_38) {
    if (key.startsWith(province)) return province;
  }
  return key;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function quantileSorted(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  const lower = sorted[base];
  const upper = sorted[base + 1] ?? lower;
  return lower + rest * (upper - lower);
}

function ranks(values: number[]): number[] {
  const descending = [...values].sort((a, b) => b - a);
  const position = new Map<number, number>();
  descending.forEach((value, index) => {
    if (!position.has(value)) position.set(value, index + 1);
  });
  return values.map((value) => position.get(value) ?? 0);
}

function nlargest<T extends Record<string, any>>(
  list: T[],
  key: string,
  count: number,
): T[] {
  return [...list]
    .sort((left, right) => Number(right[key]) - Number(left[key]))
    .slice(0, count);
}

function sumBy<T>(list: T[], getter: (item: T) => number): number {
  return list.reduce((total, item) => total + getter(item), 0);
}

// ---------------------------------------------------------------------------
// Filtering
// ---------------------------------------------------------------------------

export function years(): number[] {
  return [...new Set(loadDataset().map((row) => row.tahun))].sort((a, b) => a - b);
}

export function defaultYear(): number {
  const available = years();
  if (available.includes(2025)) return 2025;
  return available.length ? available[available.length - 1] : 0;
}

function canonical(column: StringColumn, raw: string | null | undefined): string[] {
  if (raw === null || raw === undefined) return [];
  const text = String(raw).trim();
  if (!text || ["all", "semua", "*"].includes(text.toLowerCase())) return [];
  const lookup = lookups()[column] ?? new Map<string, string>();
  const separator = text.includes("|") ? "|" : ",";
  const values: string[] = [];
  for (const piece of text.split(separator)) {
    const part = piece.trim();
    if (!part) continue;
    const value =
      column === "provinsi" ? normalizeProvince(part) : lookup.get(part.toUpperCase()) ?? part;
    if (value && !values.includes(value)) values.push(value);
  }
  return values;
}

export function parseFilters(input: RawFilterInput = {}): FilterSpec {
  const rawYear = input.tahun;
  let year: number | null;
  if (rawYear === null || rawYear === undefined || String(rawYear).trim() === "") {
    year = defaultYear();
  } else if (["all", "semua", "*"].includes(String(rawYear).trim().toLowerCase())) {
    year = null;
  } else {
    const match = String(rawYear).match(/\d{4}/);
    year = match ? Number(match[0]) : defaultYear();
  }

  return {
    tahun: year,
    provinsi: canonical("provinsi", input.provinsi),
    kabupaten: canonical("kabupaten_kota", input.kabupaten),
    jenis_usaha: canonical("jenis_usaha", input.jenis_usaha),
    sub_sector: canonical("sub_sector", input.sub_sector),
    matra: canonical("matra", input.matra),
    kelompok: canonical("kelompok_ikan", input.kelompok),
    jenis_ikan: canonical("jenis_ikan", input.jenis_ikan),
  };
}

function filterKey(spec: FilterSpec): string {
  return JSON.stringify(spec);
}

function filtered(spec: FilterSpec, ignoreYear = false): KayRow[] {
  const rows = loadDataset();
  const province = spec.provinsi.length ? new Set(spec.provinsi) : null;
  const regency = spec.kabupaten.length ? new Set(spec.kabupaten) : null;
  const usaha = spec.jenis_usaha.length ? new Set(spec.jenis_usaha) : null;
  const subSector = spec.sub_sector.length ? new Set(spec.sub_sector) : null;
  const matra = spec.matra.length ? new Set(spec.matra) : null;
  const kelompok = spec.kelompok.length ? new Set(spec.kelompok) : null;
  const species = spec.jenis_ikan.length ? new Set(spec.jenis_ikan) : null;

  return rows.filter((row) => {
    if (!ignoreYear && spec.tahun !== null && row.tahun !== spec.tahun) return false;
    if (province && !province.has(row.provinsi)) return false;
    if (regency && !regency.has(row.kabupaten_kota)) return false;
    if (usaha && !usaha.has(row.jenis_usaha)) return false;
    if (subSector && !subSector.has(row.sub_sector)) return false;
    if (matra && !matra.has(row.matra)) return false;
    if (kelompok && !kelompok.has(row.kelompok_ikan)) return false;
    if (species && !species.has(row.jenis_ikan)) return false;
    return true;
  });
}

function filterEcho(spec: FilterSpec): Record<string, unknown> {
  const available = years();
  let label: string;
  if (spec.tahun === null) {
    label = available.length ? `Semua tahun (${available[0]}–${available[available.length - 1]})` : "Semua tahun";
  } else {
    label = String(spec.tahun);
  }
  return {
    tahun: spec.tahun,
    tahun_label: label,
    provinsi: [...spec.provinsi],
    kabupaten: [...spec.kabupaten],
    jenis_usaha: [...spec.jenis_usaha],
    sub_sector: [...spec.sub_sector],
    matra: [...spec.matra],
    kelompok: [...spec.kelompok],
    jenis_ikan: [...spec.jenis_ikan],
  };
}

function scope(rows: KayRow[], spec: FilterSpec): Record<string, unknown> {
  if (rows.length === 0) {
    return {
      tahun: spec.tahun,
      tahun_label: spec.tahun === null ? "Semua tahun" : String(spec.tahun),
      is_all_years: spec.tahun === null,
      row_count: 0,
      province_count: 0,
      regency_count: 0,
      sector_count: 0,
      commodity_count: 0,
      group_count: 0,
      year_range: [],
    };
  }
  return {
    tahun: spec.tahun,
    tahun_label: spec.tahun === null ? "Semua tahun" : String(spec.tahun),
    is_all_years: spec.tahun === null,
    row_count: rows.length,
    province_count: new Set(rows.map((row) => row.provinsi)).size,
    regency_count: new Set(rows.filter((row) => row.kabupaten_kota !== "").map((row) => row.kabupaten_kota)).size,
    sector_count: new Set(rows.map((row) => row.jenis_usaha)).size,
    commodity_count: new Set(rows.map((row) => row.komoditas)).size,
    group_count: new Set(rows.map((row) => row.kelompok_ikan)).size,
    year_range: [...new Set(rows.map((row) => row.tahun))].sort((a, b) => a - b),
  };
}

// ---------------------------------------------------------------------------
// Aggregation helpers
// ---------------------------------------------------------------------------

function aggregate(rows: KayRow[], dimensions: StringColumn[]): AggRow[] {
  if (rows.length === 0) return [];
  const buckets = new Map<
    string,
    { values: string[]; volume_ton: number; nilai_rp: number; rows: number }
  >();

  for (const row of rows) {
    const values = dimensions.map((dimension) => row[dimension]);
    const key = values.join("\u0001");
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { values, volume_ton: 0, nilai_rp: 0, rows: 0 };
      buckets.set(key, bucket);
    }
    bucket.volume_ton += row.volume_ton;
    bucket.nilai_rp += row.nilai_rp;
    bucket.rows += row.row_count;
  }

  const output: AggRow[] = [...buckets.values()].map((bucket) => {
    const item: Record<string, any> = {};
    dimensions.forEach((dimension, index) => {
      item[dimension] = bucket.values[index];
    });
    item.volume_ton = bucket.volume_ton;
    item.nilai_rp = bucket.nilai_rp;
    item.rows = bucket.rows;
    return item as AggRow;
  });

  // Pandas groupby sorts by the grouping keys by default.
  output.sort((left, right) => {
    for (const dimension of dimensions) {
      const result = compareText(String(left[dimension] ?? ""), String(right[dimension] ?? ""));
      if (result !== 0) return result;
    }
    return 0;
  });
  return output;
}

function addDerived(agg: AggRow[], totalVolume: number, totalValue: number): AggRow[] {
  return agg.map((row) => ({
    ...row,
    volume_ton: Number(row.volume_ton) || 0,
    nilai_rp: Number(row.nilai_rp) || 0,
    harga_per_kg: safePrice(Number(row.volume_ton) || 0, Number(row.nilai_rp) || 0),
    share_volume: safeShare(Number(row.volume_ton) || 0, totalVolume),
    share_nilai: safeShare(Number(row.nilai_rp) || 0, totalValue),
  }));
}

function withRanks(agg: AggRow[]): AggRow[] {
  if (agg.length === 0) return agg;
  const volumeRanks = ranks(agg.map((row) => Number(row.volume_ton)));
  const valueRanks = ranks(agg.map((row) => Number(row.nilai_rp)));
  agg.forEach((row, index) => {
    row.rank_volume = volumeRanks[index];
    row.rank_nilai = valueRanks[index];
  });
  return agg;
}

function topMap(rows: KayRow[], groupColumn: StringColumn, metric: "volume_ton" | "nilai_rp" = "volume_ton"): Record<string, string> {
  const grouped = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const group = row[groupColumn];
    let commodities = grouped.get(group);
    if (!commodities) {
      commodities = new Map<string, number>();
      grouped.set(group, commodities);
    }
    commodities.set(row.komoditas, (commodities.get(row.komoditas) ?? 0) + row[metric]);
  }
  const output: Record<string, string> = {};
  for (const [group, commodities] of grouped) {
    let best = "";
    let bestValue = -Infinity;
    for (const [commodity, value] of commodities) {
      if (value > bestValue) {
        best = commodity;
        bestValue = value;
      }
    }
    output[group] = best;
  }
  return output;
}

function metricBreakdown(agg: AggRow[], labelColumn: string): Array<Record<string, unknown>> {
  return agg.map((row) => {
    const label = String(row[labelColumn] ?? "");
    return {
      key: label,
      label,
      volume_ton: round(row.volume_ton),
      nilai_rp: round(row.nilai_rp, 2),
      harga_per_kg: finite(row.harga_per_kg),
      share_volume: round(row.share_volume, 6),
      share_nilai: round(row.share_nilai, 6),
      rows: integer(row.rows),
    };
  });
}

function priceThreshold(totalVolume: number): number {
  return Math.max(PRICE_MIN_VOLUME_ABS, totalVolume * PRICE_MIN_VOLUME_SHARE);
}

function priceStats(prices: number[], minVolume: number): Record<string, unknown> {
  const clean = prices.filter((price) => Number.isFinite(price)).sort((a, b) => a - b);
  const method = "Harga per kg pada unit dengan volume di atas ambang minimum.";
  if (clean.length === 0) {
    return {
      median: null,
      p25: null,
      p75: null,
      p90: null,
      min_volume_ton: round(minVolume, 4),
      method,
    };
  }
  return {
    median: finite(quantileSorted(clean, 0.5)),
    p25: finite(quantileSorted(clean, 0.25)),
    p75: finite(quantileSorted(clean, 0.75)),
    p90: finite(quantileSorted(clean, 0.9)),
    min_volume_ton: round(minVolume, 4),
    method,
  };
}

function yearCoverage(rows: KayRow[]): Array<Record<string, unknown>> {
  if (rows.length === 0) return [];
  const buckets = new Map<number, Set<string>>();
  for (const row of rows) {
    let sectors = buckets.get(row.tahun);
    if (!sectors) {
      sectors = new Set<string>();
      buckets.set(row.tahun, sectors);
    }
    sectors.add(row.jenis_usaha);
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => left - right)
    .map(([year, sectors]) => {
      const ordered = SECTOR_ORDER.filter((sector) => sectors.has(sector));
      return {
        tahun: year,
        sectors: ordered,
        complete: ordered.length === SECTOR_ORDER.length,
      };
    });
}

function coverageNote(spec: FilterSpec, rows: KayRow[]): string {
  if (rows.length === 0) return "";
  if (spec.jenis_usaha.length > 0 || spec.sub_sector.length > 0) return "";
  const sectors = new Set(rows.map((row) => row.jenis_usaha));
  const missing = SECTOR_ORDER.filter((sector) => !sectors.has(sector));
  if (spec.tahun !== null && missing.length > 0) {
    return (
      `Tahun ${spec.tahun} tidak mencakup seluruh sub-sektor. ` +
      `Belum tersedia: ${missing.join(", ")}. Angka tidak dibandingkan ` +
      "secara apple-to-apple dengan tahun yang cakupannya lengkap."
    );
  }
  return "";
}

// ---------------------------------------------------------------------------
// Metadata + health
// ---------------------------------------------------------------------------

export function getMetadata(): Record<string, unknown> {
  return cached("metadata", () => {
    const rows = loadDataset();
    const audit = loadAudit();

    const coverageBuckets = new Map<
      number,
      { tahun: number; jenis_usaha: string[]; rows: number; volume_ton: number; nilai_rp: number }
    >();
    const coverageAgg = aggregate(rows, ["tahun" as StringColumn, "jenis_usaha"]).sort((left, right) => {
      const yearDiff = Number(left.tahun) - Number(right.tahun);
      return yearDiff !== 0 ? yearDiff : compareText(String(left.jenis_usaha), String(right.jenis_usaha));
    });
    for (const item of coverageAgg) {
      const year = Number(item.tahun);
      const bucket = coverageBuckets.get(year) ?? {
        tahun: year,
        jenis_usaha: [],
        rows: 0,
        volume_ton: 0,
        nilai_rp: 0,
      };
      bucket.jenis_usaha.push(String(item.jenis_usaha));
      bucket.rows += integer(item.rows);
      bucket.volume_ton += round(item.volume_ton);
      bucket.nilai_rp += round(item.nilai_rp, 2);
      coverageBuckets.set(year, bucket);
    }
    const coverage = [...coverageBuckets.values()]
      .sort((left, right) => left.tahun - right.tahun)
      .map((bucket) => ({
        tahun: bucket.tahun,
        jenis_usaha: SECTOR_ORDER.filter((sector) => bucket.jenis_usaha.includes(sector)),
        rows: bucket.rows,
        volume_ton: round(bucket.volume_ton),
        nilai_rp: round(bucket.nilai_rp, 2),
      }));

    const regencyPairs = new Map<string, { provinsi: string; kabupaten_kota: string }>();
    for (const row of rows) {
      if (!row.kabupaten_kota) continue;
      const key = `${row.provinsi}\u0001${row.kabupaten_kota}`;
      if (!regencyPairs.has(key)) {
        regencyPairs.set(key, {
          provinsi: row.provinsi,
          kabupaten_kota: row.kabupaten_kota,
        });
      }
    }
    const regencies = [...regencyPairs.values()].sort((left, right) => {
      const province = compareText(left.provinsi, right.provinsi);
      return province !== 0 ? province : compareText(left.kabupaten_kota, right.kabupaten_kota);
    });

    const speciesByGroup = new Map<string, Set<string>>();
    const commoditiesByGroup = new Map<string, Set<string>>();
    for (const row of rows) {
      const group = row.kelompok_ikan;
      if (!speciesByGroup.has(group)) speciesByGroup.set(group, new Set<string>());
      if (!commoditiesByGroup.has(group)) commoditiesByGroup.set(group, new Set<string>());
      if (row.jenis_ikan) speciesByGroup.get(group)!.add(row.jenis_ikan);
      if (row.komoditas) commoditiesByGroup.get(group)!.add(row.komoditas);
    }

    const jenisIkanByKelompok: Record<string, string[]> = {};
    const komoditasByKelompok: Record<string, string[]> = {};
    for (const [group, values] of speciesByGroup) {
      const species = [...values].filter(Boolean).sort(compareText);
      if (species.length > 0) jenisIkanByKelompok[group] = species;
    }
    for (const [group, values] of commoditiesByGroup) {
      komoditasByKelompok[group] = [...values].filter(Boolean).sort(compareText);
    }

    const values = (column: StringColumn): string[] => {
      const unique = new Set<string>();
      for (const row of rows) {
        const value = row[column];
        if (value && value !== "nan") unique.add(value);
      }
      return [...unique].sort(compareText);
    };

    const availableYears = years();
    const datasetInfo = (audit.dataset ?? {}) as Record<string, unknown>;

    return {
      generated_at: String(audit.generated_at ?? ""),
      dataset_name: String(datasetInfo.name ?? "Data Statistik Produksi Perikanan KKP"),
      source: String(
        datasetInfo.source ??
          "Portal Data Kementerian Kelautan dan Perikanan (KKP)",
      ),
      years: availableYears,
      default_year: defaultYear(),
      year_range:
        availableYears.length > 0
          ? { min: availableYears[0], max: availableYears[availableYears.length - 1] }
          : null,
      coverage,
      provinces: values("provinsi"),
      regencies,
      jenis_usaha: values("jenis_usaha"),
      sub_sector: values("sub_sector"),
      matra: values("matra"),
      wpp: values("wpp"),
      jenis_pembesaran: values("jenis_pembesaran"),
      jenis_perairan: values("jenis_perairan"),
      kelompok_ikan: values("kelompok_ikan"),
      jenis_ikan: values("jenis_ikan"),
      jenis_ikan_by_kelompok: jenisIkanByKelompok,
      komoditas_by_kelompok: komoditasByKelompok,
      features: {
        has_jenis_ikan_detail: values("jenis_ikan").length > 0,
        has_matra: values("matra").length > 0,
        has_wpp: values("wpp").length > 0,
        has_jenis_pembesaran: values("jenis_pembesaran").length > 0,
        has_jenis_perairan: values("jenis_perairan").length > 0,
        multi_year: availableYears.length > 1,
      },
      totals: {
        rows: rows.length,
        volume_ton: round(sumBy(rows, (row) => row.volume_ton)),
        nilai_rp: round(sumBy(rows, (row) => row.nilai_rp), 2),
      },
      audit,
    };
  });
}

export function getAudit(): Record<string, unknown> {
  return { audit: loadAudit() };
}

export function getHealth(): Record<string, unknown> {
  const rows = loadDataset();
  return {
    status: "ok",
    dataset_loaded: rows.length > 0,
    rows: rows.length,
    years: years(),
    version: APP_VERSION,
  };
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export function getOverview(spec: FilterSpec): Record<string, unknown> {
  return cached(`overview:${filterKey(spec)}`, () => {
    const rows = filtered(spec);
    const totalVolume = rows.length ? round(sumBy(rows, (row) => row.volume_ton)) : 0;
    const totalValue = rows.length ? round(sumBy(rows, (row) => row.nilai_rp), 2) : 0;
    const scopeInfo = scope(rows, spec);

    const provinces = addDerived(aggregate(rows, ["provinsi"]), totalVolume, totalValue);
    if (provinces.length > 0) {
      const regencyCounts = new Map<string, Set<string>>();
      for (const row of rows) {
        if (!row.kabupaten_kota) continue;
        let bucket = regencyCounts.get(row.provinsi);
        if (!bucket) {
          bucket = new Set<string>();
          regencyCounts.set(row.provinsi, bucket);
        }
        bucket.add(row.kabupaten_kota);
      }
      const topCommodity = topMap(rows, "provinsi");
      for (const row of provinces) {
        row.kabupaten_count = regencyCounts.get(String(row.provinsi))?.size ?? 0;
        row.top_komoditas = topCommodity[String(row.provinsi)] ?? "";
      }
      withRanks(provinces);
      provinces.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
    }

    const commodities = addDerived(
      aggregate(rows, ["komoditas", "kelompok_ikan"]),
      totalVolume,
      totalValue,
    );
    if (commodities.length > 0) {
      const detail = new Set(
        rows.filter((row) => row.jenis_ikan.length > 0).map((row) => row.komoditas),
      );
      for (const row of commodities) {
        row.has_species_detail = detail.has(String(row.komoditas));
      }
      withRanks(commodities);
      commodities.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
    }

    const unionTop = (frame: AggRow[], subset: string[], limit = 15): AggRow[] => {
      if (frame.length === 0) return [];
      const seen = new Set<string>();
      const union: AggRow[] = [];
      for (const row of [...nlargest(frame, "volume_ton", limit), ...nlargest(frame, "nilai_rp", limit)]) {
        const key = subset.map((column) => String(row[column])).join("\u0001");
        if (seen.has(key)) continue;
        seen.add(key);
        union.push(row);
      }
      return union.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
    };

    const topProvinces = unionTop(provinces, ["provinsi"]);
    const topCommodities = unionTop(commodities, ["komoditas", "kelompok_ikan"]);

    const composition = {
      jenis_usaha: metricBreakdown(
        addDerived(
          aggregate(rows, ["jenis_usaha"]).map((row) => ({ ...row, label: row.jenis_usaha })),
          totalVolume,
          totalValue,
        ),
        "label",
      ),
      sub_sector: metricBreakdown(
        addDerived(
          aggregate(rows, ["sub_sector"]).map((row) => ({ ...row, label: row.sub_sector })),
          totalVolume,
          totalValue,
        ),
        "label",
      ),
      matra: metricBreakdown(
        addDerived(
          aggregate(rows, ["matra"]).map((row) => ({ ...row, label: row.matra })),
          totalVolume,
          totalValue,
        ),
        "label",
      ),
    };

    const topProvinceRef = provinces.length
      ? {
          key: String(provinces[0].provinsi),
          label: labelProvince(String(provinces[0].provinsi)),
          volume_ton: round(provinces[0].volume_ton),
          nilai_rp: round(provinces[0].nilai_rp, 2),
          harga_per_kg: finite(provinces[0].harga_per_kg),
          share_volume: round(provinces[0].share_volume, 6),
          share_nilai: round(provinces[0].share_nilai, 6),
        }
      : null;

    const topCommodityRef = commodities.length
      ? {
          key: String(commodities[0].komoditas),
          label: String(commodities[0].komoditas),
          volume_ton: round(commodities[0].volume_ton),
          nilai_rp: round(commodities[0].nilai_rp, 2),
          harga_per_kg: finite(commodities[0].harga_per_kg),
          share_volume: round(commodities[0].share_volume, 6),
          share_nilai: round(commodities[0].share_nilai, 6),
        }
      : null;

    let yoyVolume: number | null = null;
    let yoyValue: number | null = null;
    let yoyYear: number | null = null;
    let yoyNote: string | null = null;
    if (spec.tahun !== null && rows.length > 0) {
      const previous = filtered({ ...spec, tahun: spec.tahun - 1 });
      if (previous.length > 0) {
        const previousVolume = sumBy(previous, (row) => row.volume_ton);
        const previousValue = sumBy(previous, (row) => row.nilai_rp);
        if (previousVolume > 0) yoyVolume = (totalVolume - previousVolume) / previousVolume;
        if (previousValue > 0) yoyValue = (totalValue - previousValue) / previousValue;
        yoyYear = spec.tahun - 1;

        const currentSectors = new Set(rows.map((row) => row.jenis_usaha));
        const previousSectors = new Set(previous.map((row) => row.jenis_usaha));
        const missing = [...currentSectors].filter((sector) => !previousSectors.has(sector)).sort(compareText);
        const extra = [...previousSectors].filter((sector) => !currentSectors.has(sector)).sort(compareText);
        if (missing.length > 0 || extra.length > 0) {
          const parts: string[] = [];
          if (missing.length) parts.push(`tidak ada di ${spec.tahun - 1}: ${missing.join(", ")}`);
          if (extra.length) parts.push(`hanya ada di ${spec.tahun - 1}: ${extra.join(", ")}`);
          yoyNote =
            `Cakupan sub-sektor berbeda (${parts.join("; ")}), ` +
            "sehingga pertumbuhan tidak sepenuhnya apple-to-apple.";
        }
      }
    }

    const rankedProvinces = topProvinces.map((row) => ({
      provinsi: String(row.provinsi),
      volume_ton: round(row.volume_ton),
      nilai_rp: round(row.nilai_rp, 2),
      harga_per_kg: finite(row.harga_per_kg),
      share_volume: round(row.share_volume, 6),
      share_nilai: round(row.share_nilai, 6),
      rank_volume: integer(row.rank_volume),
      rank_nilai: integer(row.rank_nilai),
      kabupaten_count: integer(row.kabupaten_count),
      top_komoditas: String(row.top_komoditas ?? ""),
      top_kelompok: "",
    }));

    const rankedCommodities = topCommodities.map((row) => ({
      komoditas: String(row.komoditas),
      kelompok_ikan: String(row.kelompok_ikan),
      volume_ton: round(row.volume_ton),
      nilai_rp: round(row.nilai_rp, 2),
      harga_per_kg: finite(row.harga_per_kg),
      share_volume: round(row.share_volume, 6),
      share_nilai: round(row.share_nilai, 6),
      rank_volume: integer(row.rank_volume),
      rank_nilai: integer(row.rank_nilai),
      has_species_detail: Boolean(row.has_species_detail),
    }));

    const map = provinces.map((row) => ({
      provinsi: String(row.provinsi),
      volume_ton: round(row.volume_ton),
      nilai_rp: round(row.nilai_rp, 2),
      harga_per_kg: finite(row.harga_per_kg),
      share_volume: round(row.share_volume, 6),
      share_nilai: round(row.share_nilai, 6),
      top_komoditas: String(row.top_komoditas ?? ""),
    }));

    return {
      filters: filterEcho(spec),
      scope: scopeInfo,
      kpis: {
        total_volume_ton: totalVolume,
        total_nilai_rp: totalValue,
        harga_per_kg: safePrice(totalVolume, totalValue),
        provinsi_count: scopeInfo.province_count,
        kabupaten_count: scopeInfo.regency_count,
        sector_count: scopeInfo.sector_count,
        top_provinsi: topProvinceRef,
        top_komoditas: topCommodityRef,
        volume_yoy_pct: yoyVolume,
        nilai_yoy_pct: yoyValue,
        yoy_reference_year: yoyYear,
        yoy_note: yoyNote,
      },
      composition,
      top_provinces: rankedProvinces,
      top_commodities: rankedCommodities,
      map,
      insights: overviewInsights(rows, provinces, commodities, totalVolume, totalValue, spec),
      coverage_note: coverageNote(spec, rows),
    };
  });
}

function overviewInsights(
  rows: KayRow[],
  provinces: AggRow[],
  commodities: AggRow[],
  totalVolume: number,
  totalValue: number,
  _spec: FilterSpec,
): Array<Record<string, unknown>> {
  if (rows.length === 0) {
    return [
      {
        id: "empty",
        tone: "warning",
        title: "Tidak ada data pada kombinasi filter ini",
        text: "Kosongkan sebagian filter atau ganti tahun untuk melihat hasil.",
        metric: null,
      },
    ];
  }

  const insights: Array<Record<string, unknown>> = [];
  const topProvince = [...provinces].sort((a, b) => Number(b.volume_ton) - Number(a.volume_ton))[0];
  insights.push({
    id: "top-province",
    tone: "info",
    title: `Sentra produksi: ${labelProvince(String(topProvince.provinsi))}`,
    text:
      `Kontribusi ${fmtPercent(Number(topProvince.share_volume))} volume dan ` +
      `${fmtPercent(Number(topProvince.share_nilai))} nilai ekonomi. ` +
      `Harga rata-rata ${fmtPrice(finite(topProvince.harga_per_kg))}.`,
    metric: "volume",
  });

  if (provinces.length > 0) {
    const top5 = nlargest(provinces, "volume_ton", 5);
    const top5Share = sumBy(top5, (row) => Number(row.share_volume));
    insights.push({
      id: "concentration",
      tone: top5Share < 0.6 ? "neutral" : "warning",
      title: "Konsentrasi wilayah",
      text:
        `Lima provinsi teratas menguasai ${fmtPercent(top5Share)} volume ` +
        `produksi; ${provinces.length > 5 ? provinces.length - 5 : 0} provinsi lainnya ` +
        "berbagi sisanya.",
      metric: "volume",
    });
  }

  if (commodities.length > 0) {
    const mass = nlargest(commodities, "volume_ton", 1)[0];
    const value = nlargest(commodities, "nilai_rp", 1)[0];
    if (String(mass.komoditas) !== String(value.komoditas)) {
      insights.push({
        id: "mass-vs-value",
        tone: "info",
        title: "Komoditas massal vs bernilai tinggi",
        text:
          `${pyTitle(String(mass.komoditas))} memimpin volume ` +
          `(${fmtPercent(Number(mass.share_volume))} pangsa) dengan harga ` +
          `${fmtPrice(finite(mass.harga_per_kg))}; ` +
          `${pyTitle(String(value.komoditas))} memimpin nilai ekonomi ` +
          `(${fmtPercent(Number(value.share_nilai))} pangsa) pada ` +
          `${fmtPrice(finite(value.harga_per_kg))}.`,
        metric: "both",
      });
    }
  }

  const threshold = priceThreshold(totalVolume);
  const eligible = commodities.filter((row) => Number(row.volume_ton) >= threshold);
  if (eligible.length > 0) {
    const prices = eligible
      .map((row) => finite(row.harga_per_kg))
      .filter((price): price is number => price !== null);
    if (prices.length > 0) {
      const premium = nlargest(
        eligible.filter((row) => finite(row.harga_per_kg) !== null),
        "harga_per_kg",
        1,
      )[0];
      const medianPrice = median(prices);
      if (premium && medianPrice && medianPrice > 0) {
        insights.push({
          id: "price-premium",
          tone: "positive",
          title: "Premium harga per kilogram",
          text:
            `${pyTitle(String(premium.komoditas))} memiliki harga ` +
            `${fmtPrice(finite(premium.harga_per_kg))}, ` +
            `${fmtNumber((finite(premium.harga_per_kg) ?? 0) / medianPrice, 1)}x median ` +
            `komoditas lain (${fmtPrice(medianPrice)}). Ambang volume ` +
            `${fmtTon(threshold)}.`,
          metric: "price",
        });
      }
    }
  }

  return insights;
}

// ---------------------------------------------------------------------------
// Sub-sector
// ---------------------------------------------------------------------------

export function getSubSector(spec: FilterSpec): Record<string, unknown> {
  return cached(`sub-sector:${filterKey(spec)}`, () => {
    const rows = filtered(spec);
    const totalVolume = rows.length ? sumBy(rows, (row) => row.volume_ton) : 0;
    const totalValue = rows.length ? sumBy(rows, (row) => row.nilai_rp) : 0;
    const scopeInfo = scope(rows, spec);

    const byUsaha = addDerived(
      aggregate(rows, ["jenis_usaha"]).map((row) => ({ ...row, label: row.jenis_usaha })),
      totalVolume,
      totalValue,
    ).sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));

    const bySub = addDerived(
      aggregate(rows, ["sub_sector"]).map((row) => ({ ...row, label: row.sub_sector })),
      totalVolume,
      totalValue,
    ).sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));

    const byMatra = addDerived(
      aggregate(rows, ["matra"]).map((row) => ({ ...row, label: row.matra })),
      totalVolume,
      totalValue,
    );
    byMatra.sort((left, right) => {
      const leftOrder = MATRA_ORDER.indexOf(String(left.label));
      const rightOrder = MATRA_ORDER.indexOf(String(right.label));
      const leftPosition = leftOrder === -1 ? 99 : leftOrder;
      const rightPosition = rightOrder === -1 ? 99 : rightOrder;
      if (leftPosition !== rightPosition) return leftPosition - rightPosition;
      return Number(right.volume_ton) - Number(left.volume_ton);
    });

    let benchmark: Array<Record<string, unknown>> = [];
    if (rows.length > 0) {
      const frame = addDerived(
        aggregate(rows, ["jenis_usaha", "sub_sector"]),
        totalVolume,
        totalValue,
      );
      const provinceCounts = new Map<string, Set<string>>();
      const commodityCounts = new Map<string, Set<string>>();
      for (const row of rows) {
        if (!provinceCounts.has(row.jenis_usaha)) provinceCounts.set(row.jenis_usaha, new Set());
        if (!commodityCounts.has(row.jenis_usaha)) commodityCounts.set(row.jenis_usaha, new Set());
        provinceCounts.get(row.jenis_usaha)!.add(row.provinsi);
        commodityCounts.get(row.jenis_usaha)!.add(row.komoditas);
      }
      frame.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
      benchmark = frame.map((row) => ({
        jenis_usaha: String(row.jenis_usaha),
        sub_sector: String(row.sub_sector),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        share_volume: round(row.share_volume, 6),
        share_nilai: round(row.share_nilai, 6),
        provinsi_count: provinceCounts.get(String(row.jenis_usaha))?.size ?? 0,
        komoditas_count: commodityCounts.get(String(row.jenis_usaha))?.size ?? 0,
      }));
    }

    const threshold = priceThreshold(totalVolume);
    const efficiency = addDerived(
      aggregate(rows, ["jenis_usaha", "sub_sector", "matra"]),
      totalVolume,
      totalValue,
    )
      .filter((row) => Number(row.volume_ton) >= threshold)
      .sort((left, right) => Number(right.harga_per_kg) - Number(left.harga_per_kg))
      .map((row) => ({
        key: `${row.jenis_usaha} · ${row.matra}`,
        label: `${row.jenis_usaha} · ${row.matra}`,
        sub_sector: String(row.sub_sector),
        matra: String(row.matra),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
      }));

    const trendRows = filtered(spec, true);
    let trend: Array<Record<string, unknown>> = [];
    let trendTotals: Array<Record<string, unknown>> = [];
    let coverage: Array<Record<string, unknown>> = [];
    if (trendRows.length > 0) {
      const trendAgg = aggregate(trendRows, ["tahun" as StringColumn, "jenis_usaha"]).sort((left, right) => {
        const yearDiff = Number(left.tahun) - Number(right.tahun);
        return yearDiff !== 0 ? yearDiff : compareText(String(left.jenis_usaha), String(right.jenis_usaha));
      });
      trend = trendAgg.map((row) => ({
        tahun: Number(row.tahun),
        jenis_usaha: String(row.jenis_usaha),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: safePrice(Number(row.volume_ton), Number(row.nilai_rp)),
      }));

      const totalBuckets = new Map<number, { volume_ton: number; nilai_rp: number; sectors: Set<string> }>();
      for (const row of trendRows) {
        const bucket = totalBuckets.get(row.tahun) ?? {
          volume_ton: 0,
          nilai_rp: 0,
          sectors: new Set<string>(),
        };
        bucket.volume_ton += row.volume_ton;
        bucket.nilai_rp += row.nilai_rp;
        bucket.sectors.add(row.jenis_usaha);
        totalBuckets.set(row.tahun, bucket);
      }
      trendTotals = [...totalBuckets.entries()]
        .sort(([left], [right]) => left - right)
        .map(([year, bucket]) => ({
          tahun: year,
          volume_ton: round(bucket.volume_ton),
          nilai_rp: round(bucket.nilai_rp, 2),
          harga_per_kg: safePrice(bucket.volume_ton, bucket.nilai_rp),
          sector_count: bucket.sectors.size,
        }));
      coverage = yearCoverage(trendRows);
    }

    const insights: Array<Record<string, unknown>> = [];
    if (rows.length > 0) {
      const usaha = byUsaha[0];
      const valueLeader = nlargest(byUsaha, "nilai_rp", 1)[0];
      insights.push({
        id: "sector-volume",
        tone: "info",
        title: `Sub-sektor dominan: ${usaha.label}`,
        text:
          `${fmtPercent(Number(usaha.share_volume))} volume dan ` +
          `${fmtPercent(Number(usaha.share_nilai))} nilai ekonomi. ` +
          `Harga rata-rata ${fmtPrice(finite(usaha.harga_per_kg))}.`,
        metric: "volume",
      });
      if (String(usaha.label) !== String(valueLeader.label)) {
        insights.push({
          id: "sector-value",
          tone: "positive",
          title: `Pemimpin nilai: ${valueLeader.label}`,
          text:
            `Kontribusi nilai ${fmtPercent(Number(valueLeader.share_nilai))} ` +
            `dengan harga ${fmtPrice(finite(valueLeader.harga_per_kg))}, ` +
            "lebih tinggi dari pemimpin volume.",
          metric: "nilai",
        });
      }
      if (byMatra.length > 0) {
        const matra = [...byMatra].sort((a, b) => Number(b.volume_ton) - Number(a.volume_ton))[0];
        insights.push({
          id: "matra",
          tone: "neutral",
          title: `Matra terbesar: ${matra.label}`,
          text:
            `Menyumbang ${fmtPercent(Number(matra.share_volume))} volume ` +
            `dan ${fmtPercent(Number(matra.share_nilai))} nilai. ` +
            `Harga ${fmtPrice(finite(matra.harga_per_kg))}.`,
          metric: "both",
        });
      }
    }

    return {
      filters: filterEcho(spec),
      scope: scopeInfo,
      by_jenis_usaha: metricBreakdown(byUsaha, "label"),
      by_sub_sector: metricBreakdown(bySub, "label"),
      by_matra: metricBreakdown(byMatra, "label"),
      benchmark,
      efficiency,
      trend,
      trend_totals: trendTotals,
      coverage,
      insights,
      trend_note:
        "Tren historis mengabaikan filter tahun, tetapi tetap mengikuti filter " +
        "wilayah, jenis usaha, matra, dan komoditas. Tahun dengan cakupan " +
        "sub-sektor tidak lengkap ditandai pada grafik.",
    };
  });
}

// ---------------------------------------------------------------------------
// Commodities
// ---------------------------------------------------------------------------

export function getCommodities(spec: FilterSpec): Record<string, unknown> {
  return cached(`commodities:${filterKey(spec)}`, () => {
    const rows = filtered(spec);
    const totalVolume = rows.length ? sumBy(rows, (row) => row.volume_ton) : 0;
    const totalValue = rows.length ? sumBy(rows, (row) => row.nilai_rp) : 0;
    const scopeInfo = scope(rows, spec);

    const commodities = addDerived(
      aggregate(rows, ["komoditas", "kelompok_ikan"]),
      totalVolume,
      totalValue,
    );
    if (commodities.length > 0) {
      const detail = new Set(
        rows.filter((row) => row.jenis_ikan.length > 0).map((row) => row.komoditas),
      );
      for (const row of commodities) {
        row.has_species_detail = detail.has(String(row.komoditas));
      }
      withRanks(commodities);
      commodities.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
    }

    const ranked = (frame: AggRow[]) =>
      frame.map((row) => ({
        komoditas: String(row.komoditas),
        kelompok_ikan: String(row.kelompok_ikan),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        share_volume: round(row.share_volume, 6),
        share_nilai: round(row.share_nilai, 6),
        rank_volume: integer(row.rank_volume),
        rank_nilai: integer(row.rank_nilai),
        has_species_detail: Boolean(row.has_species_detail),
      }));

    const topVolume = commodities.length ? ranked(nlargest(commodities, "volume_ton", 15)) : [];
    const topValue = commodities.length ? ranked(nlargest(commodities, "nilai_rp", 15)) : [];

    const threshold = priceThreshold(totalVolume);
    const eligible = commodities
      .filter((row) => Number(row.volume_ton) >= threshold)
      .filter((row) => finite(row.harga_per_kg) !== null)
      .sort((left, right) => Number(right.harga_per_kg) - Number(left.harga_per_kg));

    const priceEfficiency = eligible.slice(0, 25).map((row, index) => ({
      komoditas: String(row.komoditas),
      kelompok_ikan: String(row.kelompok_ikan),
      volume_ton: round(row.volume_ton),
      nilai_rp: round(row.nilai_rp, 2),
      harga_per_kg: finite(row.harga_per_kg),
      share_volume: round(row.share_volume, 6),
      share_nilai: round(row.share_nilai, 6),
      rank: index + 1,
    }));

    const stats = priceStats(
      eligible.map((row) => Number(row.harga_per_kg)),
      threshold,
    );

    let rankGaps: Array<Record<string, unknown>> = [];
    if (commodities.length > 0) {
      const candidates: AggRow[] = commodities
        .filter((row) => Number(row.rank_volume) <= 30 || Number(row.rank_nilai) <= 30)
        .map((row) => ({
          ...row,
          gap: Number(row.rank_nilai) - Number(row.rank_volume),
          absGap: Math.abs(Number(row.rank_nilai) - Number(row.rank_volume)),
        }) as AggRow)
        .filter((row) => row.absGap >= 3)
        .sort((left, right) => right.absGap - left.absGap)
        .slice(0, 12);
      rankGaps = candidates.map((row) => ({
        komoditas: String(row.komoditas),
        kelompok_ikan: String(row.kelompok_ikan),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        rank_volume: integer(row.rank_volume),
        rank_nilai: integer(row.rank_nilai),
        gap: integer(row.gap),
        direction: Number(row.gap) > 0 ? "volume_heavy" : "value_heavy",
      }));
    }

    return {
      filters: filterEcho(spec),
      scope: scopeInfo,
      treemap: buildTreemap(rows, totalVolume, totalValue),
      top_volume: topVolume,
      top_nilai: topValue,
      price_efficiency: priceEfficiency,
      price_stats: stats,
      rank_gaps: rankGaps,
      insights: commodityInsights(rows, commodities, stats, threshold),
      note:
        "Treemap menampilkan kelompok/komoditas teratas menurut volume dan nilai. " +
        "Cabang 'Lainnya' adalah agregasi data aktual yang tidak masuk daftar " +
        "teratas, bukan angka dummy.",
    };
  });
}

function buildTreemap(
  rows: KayRow[],
  totalVolume: number,
  totalValue: number,
): Array<Record<string, unknown>> {
  if (rows.length === 0) return [];

  const groups = aggregate(rows, ["kelompok_ikan"]);
  if (groups.length === 0) return [];
  const selectedGroups = new Set<string>([
    ...nlargest(groups, "volume_ton", 15).map((row) => String(row.kelompok_ikan)),
    ...nlargest(groups, "nilai_rp", 15).map((row) => String(row.kelompok_ikan)),
  ]);

  const leaves = aggregate(rows, ["kelompok_ikan", "komoditas"]);
  const detailByGroup = new Map<string, boolean>();
  for (const leaf of leaves) {
    const group = String(leaf.kelompok_ikan);
    if (!detailByGroup.has(group)) detailByGroup.set(group, false);
    if (String(leaf.komoditas) !== group) detailByGroup.set(group, true);
  }

  const nodes: Array<Record<string, unknown>> = [];
  const omitted = groups.filter((row) => !selectedGroups.has(String(row.kelompok_ikan)));

  for (const row of groups.filter((group) => selectedGroups.has(String(group.kelompok_ikan)))) {
    const groupName = String(row.kelompok_ikan);
    const groupVolume = Number(row.volume_ton);
    const groupValue = Number(row.nilai_rp);
    nodes.push({
      id: `g:${groupName}`,
      label: groupName,
      parent: "",
      level: 1,
      kelompok_ikan: groupName,
      volume_ton: round(groupVolume),
      nilai_rp: round(groupValue, 2),
      harga_per_kg: safePrice(groupVolume, groupValue),
      share_volume: round(safeShare(groupVolume, totalVolume), 6),
      share_nilai: round(safeShare(groupValue, totalValue), 6),
      aggregated: false,
    });

    if (!detailByGroup.get(groupName)) continue;

    const groupLeaves = leaves.filter((leaf) => String(leaf.kelompok_ikan) === groupName);
    if (groupLeaves.length === 0) continue;

    const chosen = new Set<string>([
      ...nlargest(groupLeaves, "volume_ton", 8).map((leaf) => String(leaf.komoditas)),
      ...nlargest(groupLeaves, "nilai_rp", 8).map((leaf) => String(leaf.komoditas)),
    ]);
    const chosenRows = groupLeaves
      .filter((leaf) => chosen.has(String(leaf.komoditas)))
      .sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));

    for (const child of chosenRows) {
      const commodity = String(child.komoditas);
      const volume = Number(child.volume_ton);
      const value = Number(child.nilai_rp);
      nodes.push({
        id: `c:${groupName}|${commodity}`,
        label: commodity,
        parent: `g:${groupName}`,
        level: 2,
        kelompok_ikan: groupName,
        volume_ton: round(volume),
        nilai_rp: round(value, 2),
        harga_per_kg: safePrice(volume, value),
        share_volume: round(safeShare(volume, totalVolume), 6),
        share_nilai: round(safeShare(value, totalValue), 6),
        aggregated: false,
      });
    }

    const remainder = groupLeaves.filter((leaf) => !chosen.has(String(leaf.komoditas)));
    if (remainder.length > 0) {
      const volume = sumBy(remainder, (leaf) => Number(leaf.volume_ton));
      const value = sumBy(remainder, (leaf) => Number(leaf.nilai_rp));
      nodes.push({
        id: `c:${groupName}|__lainnya__`,
        label: "Lainnya dalam kelompok",
        parent: `g:${groupName}`,
        level: 2,
        kelompok_ikan: groupName,
        volume_ton: round(volume),
        nilai_rp: round(value, 2),
        harga_per_kg: safePrice(volume, value),
        share_volume: round(safeShare(volume, totalVolume), 6),
        share_nilai: round(safeShare(value, totalValue), 6),
        aggregated: true,
      });
    }
  }

  if (omitted.length > 0) {
    const volume = sumBy(omitted, (row) => Number(row.volume_ton));
    const value = sumBy(omitted, (row) => Number(row.nilai_rp));
    if (volume > 0 || value > 0) {
      nodes.push({
        id: "g:__kelompok_lainnya__",
        label: "Kelompok lainnya",
        parent: "",
        level: 1,
        kelompok_ikan: "",
        volume_ton: round(volume),
        nilai_rp: round(value, 2),
        harga_per_kg: safePrice(volume, value),
        share_volume: round(safeShare(volume, totalVolume), 6),
        share_nilai: round(safeShare(value, totalValue), 6),
        aggregated: true,
      });
    }
  }

  return nodes;
}

function commodityInsights(
  rows: KayRow[],
  commodities: AggRow[],
  stats: Record<string, unknown>,
  threshold: number,
): Array<Record<string, unknown>> {
  if (rows.length === 0 || commodities.length === 0) {
    return [
      {
        id: "empty",
        tone: "warning",
        title: "Tidak ada komoditas pada filter ini",
        text: "Coba longgarkan filter wilayah atau komoditas.",
        metric: null,
      },
    ];
  }

  const insights: Array<Record<string, unknown>> = [];
  const mass = nlargest(commodities, "volume_ton", 1)[0];
  const value = nlargest(commodities, "nilai_rp", 1)[0];
  insights.push({
    id: "mass",
    tone: "info",
    title: `Volume terbesar: ${pyTitle(String(mass.komoditas))}`,
    text:
      `${fmtTon(Number(mass.volume_ton))} atau ` +
      `${fmtPercent(Number(mass.share_volume))} volume nasional, ` +
      `dengan harga ${fmtPrice(finite(mass.harga_per_kg))}.`,
    metric: "volume",
  });
  insights.push({
    id: "value",
    tone: "positive",
    title: `Nilai tertinggi: ${pyTitle(String(value.komoditas))}`,
    text:
      `${fmtRupiah(Number(value.nilai_rp))} atau ` +
      `${fmtPercent(Number(value.share_nilai))} nilai ekonomi, ` +
      `dengan harga ${fmtPrice(finite(value.harga_per_kg))}.`,
    metric: "nilai",
  });
  const medianPrice = finite(stats.median);
  if (medianPrice !== null) {
    insights.push({
      id: "price-median",
      tone: "neutral",
      title: "Sebaran harga per kilogram",
      text:
        `Median ${fmtPrice(medianPrice)}; rentang antarkuartil ` +
        `${fmtPrice(finite(stats.p25))}–${fmtPrice(finite(stats.p75))}. ` +
        `Hanya unit dengan volume ≥ ${fmtTon(threshold)} yang dihitung.`,
      metric: "price",
    });
  }

  const premium = nlargest(
    commodities
      .filter((row) => Number(row.volume_ton) >= threshold)
      .filter((row) => finite(row.harga_per_kg) !== null),
    "harga_per_kg",
    1,
  )[0];
  if (premium) {
    insights.push({
      id: "premium",
      tone: "positive",
      title: `Harga premium: ${pyTitle(String(premium.komoditas))}`,
      text:
        `${fmtPrice(finite(premium.harga_per_kg))} per kg pada volume ` +
        `${fmtTon(Number(premium.volume_ton))}.`,
      metric: "price",
    });
  }
  return insights;
}

// ---------------------------------------------------------------------------
// Regional
// ---------------------------------------------------------------------------

export function getRegional(spec: FilterSpec): Record<string, unknown> {
  return cached(`regional:${filterKey(spec)}`, () => {
    const rows = filtered(spec);
    const totalVolume = rows.length ? sumBy(rows, (row) => row.volume_ton) : 0;
    const totalValue = rows.length ? sumBy(rows, (row) => row.nilai_rp) : 0;
    const scopeInfo = scope(rows, spec);

    const provinces = aggregate(rows, ["provinsi"]);
    if (provinces.length > 0) {
      const regencyCounts = new Map<string, Set<string>>();
      for (const row of rows) {
        if (!row.kabupaten_kota) continue;
        let bucket = regencyCounts.get(row.provinsi);
        if (!bucket) {
          bucket = new Set<string>();
          regencyCounts.set(row.provinsi, bucket);
        }
        bucket.add(row.kabupaten_kota);
      }
      const topCommodity = topMap(rows, "provinsi");
      for (const row of provinces) {
        row.kabupaten_count = regencyCounts.get(String(row.provinsi))?.size ?? 0;
        row.top_komoditas = topCommodity[String(row.provinsi)] ?? "";
      }
      const derived = addDerived(provinces, totalVolume, totalValue);
      provinces.length = 0;
      provinces.push(...derived);
      withRanks(provinces);
      provinces.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
    }

    const regencyRows = aggregate(
      rows.filter((row) => row.kabupaten_kota !== ""),
      ["provinsi", "kabupaten_kota"],
    );
    if (regencyRows.length > 0) {
      const topCommodityByRegency = topCommodityPerRegency(rows);
      for (const row of regencyRows) {
        row.top_komoditas =
          topCommodityByRegency.get(`${row.provinsi}\u0001${row.kabupaten_kota}`) ?? "";
      }
      const derivedRegencies = addDerived(regencyRows, totalVolume, totalValue);
      regencyRows.length = 0;
      regencyRows.push(...derivedRegencies);
      withRanks(regencyRows);
      regencyRows.sort((left, right) => Number(right.volume_ton) - Number(left.volume_ton));
    }

    const disparity = {
      volume: disparityFor(provinces, "volume_ton"),
      nilai: disparityFor(provinces, "nilai_rp"),
    };

    let selectedProvince: Record<string, unknown> | null = null;
    if (spec.provinsi.length === 1 && rows.length > 0) {
      const province = spec.provinsi[0];
      const provinceRows = rows.filter((row) => row.provinsi === province);
      let selectedCommodities = aggregate(provinceRows, ["komoditas", "kelompok_ikan"]);
      if (selectedCommodities.length > 0) {
        const volume = sumBy(provinceRows, (row) => row.volume_ton);
        const value = sumBy(provinceRows, (row) => row.nilai_rp);
        selectedCommodities = addDerived(selectedCommodities, volume, value);
        withRanks(selectedCommodities);
        selectedCommodities = nlargest(selectedCommodities, "volume_ton", 10);
      }

      const selectedRegencies =
        regencyRows.length > 0
          ? regencyRows.filter((row) => row.provinsi === province)
          : regencyRows;

      const topCommodity = topGroupValue(provinceRows, "komoditas");
      const topGroup = topGroupValue(provinceRows, "kelompok_ikan");

      selectedProvince = {
        provinsi: province,
        kabupaten_count: new Set(
          provinceRows.filter((row) => row.kabupaten_kota).map((row) => row.kabupaten_kota),
        ).size,
        top_komoditas: topCommodity,
        top_kelompok: topGroup,
        commodities: selectedCommodities.map((row) => ({
          komoditas: String(row.komoditas),
          kelompok_ikan: String(row.kelompok_ikan),
          volume_ton: round(row.volume_ton),
          nilai_rp: round(row.nilai_rp, 2),
          harga_per_kg: finite(row.harga_per_kg),
          share_volume: round(row.share_volume, 6),
          share_nilai: round(row.share_nilai, 6),
          rank_volume: integer(row.rank_volume),
          rank_nilai: integer(row.rank_nilai),
          has_species_detail: provinceRows.some(
            (item) => item.komoditas === row.komoditas && item.jenis_ikan.length > 0,
          ),
        })),
        regencies: selectedRegencies.slice(0, 25).map((row) => ({
          provinsi: String(row.provinsi),
          kabupaten_kota: String(row.kabupaten_kota),
          volume_ton: round(row.volume_ton),
          nilai_rp: round(row.nilai_rp, 2),
          harga_per_kg: finite(row.harga_per_kg),
          share_volume: round(row.share_volume, 6),
          share_nilai: round(row.share_nilai, 6),
          rank_volume: integer(row.rank_volume),
          rank_nilai: integer(row.rank_nilai),
          top_komoditas: String(row.top_komoditas ?? ""),
          top_kelompok: "",
        })),
      };
    }

    const insights: Array<Record<string, unknown>> = [];
    if (provinces.length > 0) {
      const top = provinces[0];
      insights.push({
        id: "top-province",
        tone: "info",
        title: `Provinsi teratas: ${labelProvince(String(top.provinsi))}`,
        text:
          `${fmtTon(Number(top.volume_ton))} ` +
          `(${fmtPercent(Number(top.share_volume))} pangsa volume) dan ` +
          `${fmtRupiah(Number(top.nilai_rp))} nilai ekonomi.`,
        metric: "both",
      });
      const top5Volume = sumBy(nlargest(provinces, "volume_ton", 5), (row) => Number(row.share_volume));
      const top5Value = sumBy(nlargest(provinces, "nilai_rp", 5), (row) => Number(row.share_nilai));
      insights.push({
        id: "concentration",
        tone: top5Volume >= 0.6 ? "warning" : "neutral",
        title: "Ketimpangan wilayah",
        text:
          `5 provinsi teratas menguasai ${fmtPercent(top5Volume)} volume dan ` +
          `${fmtPercent(top5Value)} nilai. Gini volume ` +
          `${fmtNumber(Number((disparity.volume as Record<string, unknown>).gini), 3)}; ` +
          `HHI ${fmtNumber(Number((disparity.volume as Record<string, unknown>).hhi), 3)}.`,
        metric: "volume",
      });
    }
    if (regencyRows.length > 0) {
      const top = regencyRows[0];
      insights.push({
        id: "top-regency",
        tone: "positive",
        title: `Kab/Kota teratas: ${pyTitle(String(top.kabupaten_kota))}`,
        text:
          `Di ${labelProvince(String(top.provinsi))}, dengan ` +
          `${fmtTon(Number(top.volume_ton))} volume; komoditas ` +
          `unggulan ${pyTitle(String(top.top_komoditas ?? ""))}.`,
        metric: "volume",
      });
    }

    return {
      filters: filterEcho(spec),
      scope: scopeInfo,
      provinces: provinces.map((row) => ({
        provinsi: String(row.provinsi),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        share_volume: round(row.share_volume, 6),
        share_nilai: round(row.share_nilai, 6),
        rank_volume: integer(row.rank_volume),
        rank_nilai: integer(row.rank_nilai),
        kabupaten_count: integer(row.kabupaten_count),
        top_komoditas: String(row.top_komoditas ?? ""),
        top_kelompok: "",
      })),
      kabupaten: regencyRows.map((row) => ({
        provinsi: String(row.provinsi),
        kabupaten_kota: String(row.kabupaten_kota),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        share_volume: round(row.share_volume, 6),
        share_nilai: round(row.share_nilai, 6),
        rank_volume: integer(row.rank_volume),
        rank_nilai: integer(row.rank_nilai),
        top_komoditas: String(row.top_komoditas ?? ""),
        top_kelompok: "",
      })),
      map: provinces.map((row) => ({
        provinsi: String(row.provinsi),
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        share_volume: round(row.share_volume, 6),
        share_nilai: round(row.share_nilai, 6),
        top_komoditas: String(row.top_komoditas ?? ""),
      })),
      disparity,
      selected_province: selectedProvince,
      insights,
    };
  });
}

function topCommodityPerRegency(rows: KayRow[]): Map<string, string> {
  const grouped = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (!row.kabupaten_kota) continue;
    const key = `${row.provinsi}\u0001${row.kabupaten_kota}`;
    let commodities = grouped.get(key);
    if (!commodities) {
      commodities = new Map<string, number>();
      grouped.set(key, commodities);
    }
    commodities.set(row.komoditas, (commodities.get(row.komoditas) ?? 0) + row.volume_ton);
  }
  const output = new Map<string, string>();
  for (const [key, commodities] of grouped) {
    let best = "";
    let bestValue = -Infinity;
    for (const [commodity, value] of commodities) {
      if (value > bestValue) {
        best = commodity;
        bestValue = value;
      }
    }
    output.set(key, best);
  }
  return output;
}

function topGroupValue(rows: KayRow[], column: StringColumn): string {
  const grouped = new Map<string, number>();
  for (const row of rows) {
    grouped.set(row[column], (grouped.get(row[column]) ?? 0) + row.volume_ton);
  }
  let best = "";
  let bestValue = -Infinity;
  for (const [value, volume] of grouped) {
    if (volume > bestValue) {
      best = value;
      bestValue = volume;
    }
  }
  return best;
}

function disparityFor(frame: AggRow[], metric: string): Record<string, unknown> {
  if (frame.length === 0) {
    return { gini: 0, hhi: 0, top5_share: 0, top10_share: 0, count: 0, lorenz: [] };
  }
  const values = frame
    .map((row) => Math.max(0, Number(row[metric]) || 0))
    .sort((a, b) => a - b);
  const total = sumBy(values, (value) => value);
  const count = values.length;
  if (total <= 0) {
    return { gini: 0, hhi: 0, top5_share: 0, top10_share: 0, count, lorenz: [] };
  }
  const shares = values.map((value) => value / total);
  let weighted = 0;
  values.forEach((value, index) => {
    weighted += (index + 1) * value;
  });
  const gini = (2 * weighted) / (count * total) - (count + 1) / count;
  const hhi = sumBy(shares, (value) => value ** 2);
  const descending = [...shares].sort((a, b) => b - a);

  const lorenz: Array<Record<string, unknown>> = [];
  let cumulative = 0;
  shares.forEach((share, index) => {
    cumulative += share;
    lorenz.push({
      rank: index + 1,
      share: round(share, 6),
      cumulative_share: round(cumulative, 6),
    });
  });

  return {
    gini: round(Math.max(0, Math.min(1, gini)), 4),
    hhi: round(hhi, 4),
    top5_share: round(sumBy(descending.slice(0, 5), (value) => value), 6),
    top10_share: round(sumBy(descending.slice(0, 10), (value) => value), 6),
    count,
    lorenz,
  };
}

// ---------------------------------------------------------------------------
// Deep dive
// ---------------------------------------------------------------------------

export function getDeepDive(
  spec: FilterSpec,
  groupByInput: string = "komoditas",
): Record<string, unknown> {
  const groupBy = groupByInput === "provinsi" ? "provinsi" : "komoditas";
  return cached(`deep-dive:${filterKey(spec)}:${groupBy}`, () => {
    const rows = filtered(spec);
    const totalVolume = rows.length ? sumBy(rows, (row) => row.volume_ton) : 0;
    const totalValue = rows.length ? sumBy(rows, (row) => row.nilai_rp) : 0;
    const scopeInfo = scope(rows, spec);

    let selected: AggRow[] = [];
    let note = "";

    if (rows.length > 0 && groupBy === "komoditas") {
      const agg = addDerived(
        aggregate(rows, ["komoditas", "kelompok_ikan"]),
        totalVolume,
        totalValue,
      );
      const seen = new Set<string>();
      for (const row of [...nlargest(agg, "volume_ton", 120), ...nlargest(agg, "nilai_rp", 120)]) {
        const key = `${row.komoditas}\u0001${row.kelompok_ikan}`;
        if (seen.has(key)) continue;
        seen.add(key);
        selected.push(row);
      }
      note =
        "Scatter menampilkan gabungan 120 komoditas teratas menurut volume dan " +
        "120 teratas menurut nilai; total pangsa tetap dihitung dari seluruh data.";
    } else if (rows.length > 0) {
      const agg = addDerived(aggregate(rows, ["provinsi"]), totalVolume, totalValue);
      const dominant = new Map<string, Map<string, number>>();
      for (const row of rows) {
        let sectors = dominant.get(row.provinsi);
        if (!sectors) {
          sectors = new Map<string, number>();
          dominant.set(row.provinsi, sectors);
        }
        sectors.set(row.sub_sector, (sectors.get(row.sub_sector) ?? 0) + row.volume_ton);
      }
      for (const row of agg) {
        const sectors = dominant.get(String(row.provinsi));
        let best = "";
        let bestValue = -Infinity;
        if (sectors) {
          for (const [sector, value] of sectors) {
            if (value > bestValue) {
              best = sector;
              bestValue = value;
            }
          }
        }
        row.dimension = best;
      }
      selected = agg;
      note =
        "Scatter menampilkan seluruh provinsi. Warna menunjukkan sub-sektor " +
        "dominan (volume terbesar) di provinsi tersebut.";
    }

    const scatter: Array<Record<string, unknown>> = [];
    let medians: Record<string, number> = {};
    let quadrants: Array<Record<string, unknown>> = [];

    if (selected.length > 0) {
      const medianVolume = median(selected.map((row) => Number(row.volume_ton))) ?? 0;
      const medianValue = median(selected.map((row) => Number(row.nilai_rp))) ?? 0;
      medians = {
        volume_ton: round(medianVolume),
        nilai_rp: round(medianValue, 2),
      };
      const labels: Record<string, string> = {
        high_volume_high_value: "High Volume – High Value",
        low_volume_high_value: "Low Volume – High Value",
        high_volume_low_value: "High Volume – Low Value",
        low_volume_low_value: "Low Volume – Low Value",
      };
      const buckets: Record<string, { count: number; volume_ton: number; nilai_rp: number }> = {};
      for (const key of Object.keys(labels)) {
        buckets[key] = { count: 0, volume_ton: 0, nilai_rp: 0 };
      }

      for (const row of selected) {
        const volume = Number(row.volume_ton);
        const value = Number(row.nilai_rp);
        const quadrant =
          volume >= medianVolume
            ? value >= medianValue
              ? "high_volume_high_value"
              : "high_volume_low_value"
            : value >= medianValue
              ? "low_volume_high_value"
              : "low_volume_low_value";
        buckets[quadrant].count += 1;
        buckets[quadrant].volume_ton += volume;
        buckets[quadrant].nilai_rp += value;

        if (groupBy === "komoditas") {
          scatter.push({
            key: String(row.komoditas),
            label: String(row.komoditas),
            volume_ton: round(volume),
            nilai_rp: round(value, 2),
            harga_per_kg: finite(row.harga_per_kg),
            share_volume: round(row.share_volume, 6),
            share_nilai: round(row.share_nilai, 6),
            dimension: String(row.kelompok_ikan),
            quadrant,
            provinsi: "",
            kelompok_ikan: String(row.kelompok_ikan),
          });
        } else {
          scatter.push({
            key: String(row.provinsi),
            label: labelProvince(String(row.provinsi)),
            volume_ton: round(volume),
            nilai_rp: round(value, 2),
            harga_per_kg: finite(row.harga_per_kg),
            share_volume: round(row.share_volume, 6),
            share_nilai: round(row.share_nilai, 6),
            dimension: String(row.dimension ?? ""),
            quadrant,
            provinsi: String(row.provinsi),
            kelompok_ikan: "",
          });
        }
      }

      quadrants = Object.entries(labels).map(([quadrant, label]) => ({
        quadrant,
        label,
        count: buckets[quadrant].count,
        volume_ton: round(buckets[quadrant].volume_ton),
        nilai_rp: round(buckets[quadrant].nilai_rp, 2),
        share_volume: round(
          safeShare(buckets[quadrant].volume_ton, totalVolume),
          6,
        ),
        share_nilai: round(safeShare(buckets[quadrant].nilai_rp, totalValue), 6),
      }));
    }

    const heatmap = buildHeatmap(rows, totalVolume, totalValue);

    const threshold = priceThreshold(totalVolume);
    let outliers: Array<Record<string, unknown>> = [];
    let stats: Record<string, unknown> = {
      median: null,
      p25: null,
      p75: null,
      p90: null,
      min_volume_ton: round(threshold, 4),
      method: "Harga per kg pada unit dengan volume di atas ambang minimum.",
    };

    let outlierFrame: AggRow[] = [];
    if (rows.length > 0) {
      outlierFrame = addDerived(
        aggregate(
          rows,
          groupBy === "komoditas"
            ? ["komoditas", "kelompok_ikan"]
            : ["provinsi"],
        ),
        totalVolume,
        totalValue,
      );
    }
    outlierFrame = outlierFrame
      .filter((row) => Number(row.volume_ton) >= threshold)
      .filter((row) => finite(row.harga_per_kg) !== null)
      .sort((left, right) => Number(right.harga_per_kg) - Number(left.harga_per_kg));

    if (outlierFrame.length > 0) {
      stats = priceStats(
        outlierFrame.map((row) => Number(row.harga_per_kg)),
        threshold,
      );
      if (outlierFrame.length >= 4) {
        const sortedPrices = outlierFrame
          .map((row) => Number(row.harga_per_kg))
          .sort((a, b) => a - b);
        const q1 = quantileSorted(sortedPrices, 0.25) ?? 0;
        const q3 = quantileSorted(sortedPrices, 0.75) ?? 0;
        const iqr = q3 - q1;
        const upper = q3 + 1.5 * iqr;
        const lower = Math.max(0, q1 - 1.5 * iqr);
        outliers = outlierFrame
          .filter((row) => Number(row.harga_per_kg) > upper || Number(row.harga_per_kg) < lower)
          .sort((left, right) => Number(right.harga_per_kg) - Number(left.harga_per_kg))
          .slice(0, 12)
          .map((row) => {
            const key = groupBy === "komoditas" ? String(row.komoditas) : String(row.provinsi);
            return {
              key,
              label: key,
              volume_ton: round(row.volume_ton),
              nilai_rp: round(row.nilai_rp, 2),
              harga_per_kg: finite(row.harga_per_kg) ?? 0,
              reason:
                Number(row.harga_per_kg) > upper
                  ? "Harga per kg di atas Q3 + 1,5 IQR"
                  : "Harga per kg di bawah Q1 - 1,5 IQR",
            };
          });
      }
    }

    const insights: Array<Record<string, unknown>> = [];
    if (rows.length > 0 && quadrants.length > 0) {
      const star = quadrants.find((item) => item.quadrant === "high_volume_high_value");
      const mass = quadrants.find((item) => item.quadrant === "high_volume_low_value");
      if (star) {
        insights.push({
          id: "quadrant-star",
          tone: "positive",
          title: "Kuadran bintang",
          text:
            `${star.count} unit berada di High Volume–High Value, ` +
            `menyumbang ${fmtPercent(Number(star.share_volume))} volume dan ` +
            `${fmtPercent(Number(star.share_nilai))} nilai.`,
          metric: "both",
        });
      }
      if (mass && Number(mass.count) > 0) {
        insights.push({
          id: "quadrant-mass",
          tone: "warning",
          title: "Volume tinggi, nilai rendah",
          text:
            `${mass.count} unit berada di kuadran ini dengan ` +
            `${fmtPercent(Number(mass.share_volume))} volume tetapi hanya ` +
            `${fmtPercent(Number(mass.share_nilai))} nilai ekonomi.`,
          metric: "both",
        });
      }
      const medianPrice = finite(stats.median);
      if (medianPrice !== null) {
        insights.push({
          id: "price-median",
          tone: "neutral",
          title: "Median harga per kilogram",
          text:
            `${fmtPrice(medianPrice)} pada unit dengan volume ` +
            `≥ ${fmtTon(threshold)}. Garis kuadran memakai median ` +
            "volume dan median nilai.",
          metric: "price",
        });
      }
    }

    return {
      filters: filterEcho(spec),
      scope: scopeInfo,
      group_by: groupBy,
      scatter,
      medians,
      quadrants,
      heatmap,
      outliers,
      price_stats: stats,
      insights,
      note,
    };
  });
}

function buildHeatmap(
  rows: KayRow[],
  totalVolume: number,
  totalValue: number,
): Record<string, unknown> {
  if (rows.length === 0) {
    return { provinces: [], groups: [], volume: [], nilai: [], cells: [] };
  }

  const provincesAgg = aggregate(rows, ["provinsi"]);
  const groupsAgg = aggregate(rows, ["kelompok_ikan"]);
  const provinces = [
    ...new Set([
      ...nlargest(provincesAgg, "volume_ton", 15).map((row) => String(row.provinsi)),
      ...nlargest(provincesAgg, "nilai_rp", 15).map((row) => String(row.provinsi)),
    ]),
  ];
  const groups = [
    ...new Set([
      ...nlargest(groupsAgg, "volume_ton", 15).map((row) => String(row.kelompok_ikan)),
      ...nlargest(groupsAgg, "nilai_rp", 15).map((row) => String(row.kelompok_ikan)),
    ]),
  ];

  const provinceSet = new Set(provinces);
  const groupSet = new Set(groups);
  const pivotVolume = new Map<string, number>();
  const pivotValue = new Map<string, number>();

  for (const row of rows) {
    if (!provinceSet.has(row.provinsi) || !groupSet.has(row.kelompok_ikan)) continue;
    const key = `${row.provinsi}\u0001${row.kelompok_ikan}`;
    pivotVolume.set(key, (pivotVolume.get(key) ?? 0) + row.volume_ton);
    pivotValue.set(key, (pivotValue.get(key) ?? 0) + row.nilai_rp);
  }

  const rowVolume = new Map<string, number>();
  const rowValue = new Map<string, number>();
  for (const province of provinces) {
    let volume = 0;
    let value = 0;
    for (const group of groups) {
      const key = `${province}\u0001${group}`;
      volume += pivotVolume.get(key) ?? 0;
      value += pivotValue.get(key) ?? 0;
    }
    rowVolume.set(province, volume);
    rowValue.set(province, value);
  }

  const cells: Array<Record<string, unknown>> = [];
  const volumeMatrix: number[][] = [];
  const valueMatrix: number[][] = [];
  for (const province of provinces) {
    const volumeRow: number[] = [];
    const valueRow: number[] = [];
    for (const group of groups) {
      const key = `${province}\u0001${group}`;
      const volume = pivotVolume.get(key) ?? 0;
      const value = pivotValue.get(key) ?? 0;
      volumeRow.push(round(volume));
      valueRow.push(round(value, 2));
      if (volume <= 0 && value <= 0) continue;
      const totalRowVolume = rowVolume.get(province) ?? 0;
      const totalRowValue = rowValue.get(province) ?? 0;
      cells.push({
        provinsi: province,
        kelompok_ikan: group,
        volume_ton: round(volume),
        nilai_rp: round(value, 2),
        harga_per_kg: safePrice(volume, value),
        share_row_volume: round(
          totalRowVolume > 0 ? volume / totalRowVolume : 0,
          6,
        ),
        share_row_nilai: round(
          totalRowValue > 0 ? value / totalRowValue : 0,
          6,
        ),
      });
    }
    volumeMatrix.push(volumeRow);
    valueMatrix.push(valueRow);
  }

  void totalVolume;
  void totalValue;
  return {
    provinces,
    groups,
    volume: volumeMatrix,
    nilai: valueMatrix,
    cells,
  };
}

// ---------------------------------------------------------------------------
// Explorer
// ---------------------------------------------------------------------------

export interface ExplorerOptions {
  page?: number;
  page_size?: number;
  search?: string;
  sorting?: string;
}

interface SortColumn {
  column: string;
  direction: "asc" | "desc";
}

function parseSorting(sorting: string): SortColumn[] {
  if (!sorting) return [];
  const parsed: SortColumn[] = [];
  for (const part of sorting.split(",")) {
    const bits = part.trim().split(":");
    const column = (bits[0] ?? "").trim();
    if (!column || !SORTABLE.has(column)) continue;
    const direction =
      bits.length > 1 && bits[1].toLowerCase().startsWith("desc") ? "desc" : "asc";
    parsed.push({ column, direction });
  }
  return parsed;
}

function searchRows(rows: KayRow[], search: string): KayRow[] {
  const needle = search.trim();
  if (!needle) return rows;
  const lower = needle.toLowerCase();
  return rows.filter((row) =>
    SEARCHABLE.some((column) => String(row[column]).toLowerCase().includes(lower)),
  );
}

function sortRows(rows: KayRow[], sortColumns: SortColumn[]): KayRow[] {
  if (sortColumns.length === 0) {
    return [...rows].sort((left, right) => {
      if (left.tahun !== right.tahun) return right.tahun - left.tahun;
      const province = compareText(left.provinsi, right.provinsi);
      if (province !== 0) return province;
      const regency = compareText(left.kabupaten_kota, right.kabupaten_kota);
      if (regency !== 0) return regency;
      return compareText(left.komoditas, right.komoditas);
    });
  }

  return [...rows].sort((left, right) => {
    for (const { column, direction } of sortColumns) {
      const leftValue = left[column as keyof KayRow];
      const rightValue = right[column as keyof KayRow];
      let result: number;
      if (typeof leftValue === "number" || typeof rightValue === "number") {
        result = Number(leftValue) - Number(rightValue);
      } else {
        result = compareText(String(leftValue ?? ""), String(rightValue ?? ""));
      }
      if (result !== 0) return direction === "asc" ? result : -result;
    }
    return 0;
  });
}

export function getExplorer(spec: FilterSpec, options: ExplorerOptions = {}): Record<string, unknown> {
  const page = Math.max(1, integer(options.page ?? 1));
  const pageSize = Math.max(
    1,
    Math.min(integer(options.page_size ?? DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  );
  const search = (options.search ?? "").trim();
  const sorting = options.sorting ?? "";
  const sortColumns = parseSorting(sorting);
  const key = `explorer:${filterKey(spec)}:${page}:${pageSize}:${search}:${sorting}`;

  return cached(key, () => {
    let rows = filtered(spec);
    rows = searchRows(rows, search);
    rows = sortRows(rows, sortColumns);

    const total = rows.length;
    const totalPages = total > 0 ? Math.ceil(total / pageSize) : 0;
    const start = (page - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);

    return {
      filters: filterEcho(spec),
      scope: scope(rows, spec),
      page,
      page_size: pageSize,
      total,
      total_pages: totalPages,
      sorting: sortColumns.map((item) => ({
        id: item.column,
        desc: item.direction === "desc",
      })),
      search,
      rows: pageRows.map((row) => ({
        tahun: row.tahun,
        provinsi: row.provinsi,
        kabupaten_kota: row.kabupaten_kota,
        jenis_usaha: row.jenis_usaha,
        sub_sector: row.sub_sector,
        matra: row.matra,
        wpp: row.wpp,
        jenis_pembesaran: row.jenis_pembesaran,
        jenis_perairan: row.jenis_perairan,
        kelompok_ikan: row.kelompok_ikan,
        jenis_ikan: row.jenis_ikan,
        komoditas: row.komoditas,
        volume_ton: round(row.volume_ton),
        nilai_rp: round(row.nilai_rp, 2),
        harga_per_kg: finite(row.harga_per_kg),
        row_count: integer(row.row_count),
      })),
      columns: EXPLORER_COLUMNS.map((column) => ({
        key: column.key as string,
        label: column.label,
        type: column.type,
      })),
    };
  });
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function exportCsv(spec: FilterSpec, options: ExplorerOptions = {}): string {
  let rows = filtered(spec);
  rows = searchRows(rows, options.search ?? "");
  rows = sortRows(rows, parseSorting(options.sorting ?? ""));

  const header = EXPLORER_COLUMNS.map((column) => column.label).join(",");
  const body = rows
    .map((row) =>
      EXPLORER_COLUMNS.map((column) => csvCell(row[column.key])).join(","),
    )
    .join("\n");
  return `${header}\n${body}\n`;
}

// ---------------------------------------------------------------------------
// Public store facade
// ---------------------------------------------------------------------------

export const dataStore = {
  years,
  defaultYear,
  parseFilters,
  metadata: getMetadata,
  audit: getAudit,
  health: getHealth,
  overview: getOverview,
  subSector: getSubSector,
  commodities: getCommodities,
  regional: getRegional,
  deepDive: getDeepDive,
  explorer: getExplorer,
  exportCsv,
};

export default dataStore;
