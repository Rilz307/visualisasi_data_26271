import { z } from "zod";

const num = z.number();
const nullableNum = z.number().nullable();
const nullableNumOptional = z.number().nullable().optional();

export const InsightSchema = z
  .object({
    id: z.string(),
    tone: z.enum(["info", "positive", "warning", "neutral"]),
    title: z.string(),
    text: z.string(),
    metric: z.string().nullable().optional(),
  })
  .passthrough();

export const FilterEchoSchema = z
  .object({
    tahun: z.number().nullable(),
    tahun_label: z.string(),
    provinsi: z.array(z.string()),
    kabupaten: z.array(z.string()),
    jenis_usaha: z.array(z.string()),
    sub_sector: z.array(z.string()),
    matra: z.array(z.string()),
    kelompok: z.array(z.string()),
    jenis_ikan: z.array(z.string()),
  })
  .passthrough();

export const ScopeSchema = z
  .object({
    tahun: z.number().nullable(),
    tahun_label: z.string(),
    is_all_years: z.boolean(),
    row_count: z.number(),
    province_count: z.number(),
    regency_count: z.number(),
    sector_count: z.number(),
    commodity_count: z.number(),
    group_count: z.number(),
    year_range: z.array(z.number()),
  })
  .passthrough();

export const MetricRefSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
  })
  .passthrough();

export const MetricBreakdownSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    rows: z.number(),
  })
  .passthrough();

export const RankedRegionSchema = z
  .object({
    provinsi: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    rank_volume: z.number(),
    rank_nilai: z.number(),
    kabupaten_count: z.number(),
    top_komoditas: z.string(),
    top_kelompok: z.string().optional(),
  })
  .passthrough();

export const RankedRegencySchema = z
  .object({
    provinsi: z.string(),
    kabupaten_kota: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    rank_volume: z.number(),
    rank_nilai: z.number(),
    top_komoditas: z.string(),
  })
  .passthrough();

export const RankedCommoditySchema = z
  .object({
    komoditas: z.string(),
    kelompok_ikan: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    rank_volume: z.number(),
    rank_nilai: z.number(),
    has_species_detail: z.boolean(),
  })
  .passthrough();

export const MapProvinceSchema = z
  .object({
    provinsi: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    top_komoditas: z.string(),
  })
  .passthrough();

export const KpiSchema = z
  .object({
    total_volume_ton: num,
    total_nilai_rp: num,
    harga_per_kg: nullableNum,
    provinsi_count: z.number(),
    kabupaten_count: z.number(),
    sector_count: z.number(),
    top_provinsi: MetricRefSchema.nullable(),
    top_komoditas: MetricRefSchema.nullable(),
    volume_yoy_pct: nullableNum,
    nilai_yoy_pct: nullableNum,
    yoy_reference_year: z.number().nullable(),
    yoy_note: z.string().nullable(),
  })
  .passthrough();

export const CompositionSchema = z
  .object({
    jenis_usaha: z.array(MetricBreakdownSchema),
    sub_sector: z.array(MetricBreakdownSchema),
    matra: z.array(MetricBreakdownSchema),
  })
  .passthrough();

export const OverviewSchema = z
  .object({
    filters: FilterEchoSchema,
    scope: ScopeSchema,
    kpis: KpiSchema,
    composition: CompositionSchema,
    top_provinces: z.array(RankedRegionSchema),
    top_commodities: z.array(RankedCommoditySchema),
    map: z.array(MapProvinceSchema),
    insights: z.array(InsightSchema),
    coverage_note: z.string(),
  })
  .passthrough();

export const BenchmarkSchema = z
  .object({
    jenis_usaha: z.string(),
    sub_sector: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    provinsi_count: z.number(),
    komoditas_count: z.number(),
  })
  .passthrough();

export const EfficiencySchema = z
  .object({
    key: z.string(),
    label: z.string(),
    sub_sector: z.string(),
    matra: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
  })
  .passthrough();

export const TrendSchema = z
  .object({
    tahun: z.number(),
    jenis_usaha: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
  })
  .passthrough();

export const TrendTotalSchema = z
  .object({
    tahun: z.number(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    sector_count: z.number(),
  })
  .passthrough();

export const CoverageYearSchema = z
  .object({
    tahun: z.number(),
    sectors: z.array(z.string()),
    complete: z.boolean(),
  })
  .passthrough();

export const SubSectorSchema = z
  .object({
    filters: FilterEchoSchema,
    scope: ScopeSchema,
    by_jenis_usaha: z.array(MetricBreakdownSchema),
    by_sub_sector: z.array(MetricBreakdownSchema),
    by_matra: z.array(MetricBreakdownSchema),
    benchmark: z.array(BenchmarkSchema),
    efficiency: z.array(EfficiencySchema),
    trend: z.array(TrendSchema),
    trend_totals: z.array(TrendTotalSchema),
    coverage: z.array(CoverageYearSchema),
    insights: z.array(InsightSchema),
    trend_note: z.string(),
  })
  .passthrough();

export const TreemapNodeSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    parent: z.string(),
    level: z.number(),
    kelompok_ikan: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    aggregated: z.boolean(),
  })
  .passthrough();

export const PriceStatsSchema = z
  .object({
    median: nullableNum,
    p25: nullableNum,
    p75: nullableNum,
    p90: nullableNum,
    min_volume_ton: num,
    method: z.string(),
  })
  .passthrough();

export const PriceEfficiencySchema = z
  .object({
    komoditas: z.string(),
    kelompok_ikan: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    rank: z.number(),
  })
  .passthrough();

export const RankGapSchema = z
  .object({
    komoditas: z.string(),
    kelompok_ikan: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    rank_volume: z.number(),
    rank_nilai: z.number(),
    gap: z.number(),
    direction: z.enum(["volume_heavy", "value_heavy"]),
  })
  .passthrough();

export const CommoditiesSchema = z
  .object({
    filters: FilterEchoSchema,
    scope: ScopeSchema,
    treemap: z.array(TreemapNodeSchema),
    top_volume: z.array(RankedCommoditySchema),
    top_nilai: z.array(RankedCommoditySchema),
    price_efficiency: z.array(PriceEfficiencySchema),
    price_stats: PriceStatsSchema,
    rank_gaps: z.array(RankGapSchema),
    insights: z.array(InsightSchema),
    note: z.string(),
  })
  .passthrough();

export const LorenzSchema = z
  .object({
    rank: z.number(),
    share: num,
    cumulative_share: num,
  })
  .passthrough();

export const DisparityMetricSchema = z
  .object({
    gini: num,
    hhi: num,
    top5_share: num,
    top10_share: num,
    count: z.number(),
    lorenz: z.array(LorenzSchema),
  })
  .passthrough();

export const DisparitySchema = z
  .object({
    volume: DisparityMetricSchema,
    nilai: DisparityMetricSchema,
  })
  .passthrough();

export const SelectedProvinceSchema = z
  .object({
    provinsi: z.string(),
    kabupaten_count: z.number(),
    top_komoditas: z.string(),
    top_kelompok: z.string(),
    commodities: z.array(RankedCommoditySchema),
    regencies: z.array(RankedRegencySchema),
  })
  .passthrough();

export const RegionalSchema = z
  .object({
    filters: FilterEchoSchema,
    scope: ScopeSchema,
    provinces: z.array(RankedRegionSchema),
    kabupaten: z.array(RankedRegencySchema),
    map: z.array(MapProvinceSchema),
    disparity: DisparitySchema,
    selected_province: SelectedProvinceSchema.nullable(),
    insights: z.array(InsightSchema),
  })
  .passthrough();

export const ScatterPointSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_volume: num,
    share_nilai: num,
    dimension: z.string(),
    quadrant: z.enum([
      "high_volume_high_value",
      "low_volume_high_value",
      "high_volume_low_value",
      "low_volume_low_value",
    ]),
    provinsi: z.string(),
    kelompok_ikan: z.string(),
  })
  .passthrough();

export const QuadrantSchema = z
  .object({
    quadrant: z.string(),
    label: z.string(),
    count: z.number(),
    volume_ton: num,
    nilai_rp: num,
    share_volume: num,
    share_nilai: num,
  })
  .passthrough();

export const HeatmapCellSchema = z
  .object({
    provinsi: z.string(),
    kelompok_ikan: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    share_row_volume: num,
    share_row_nilai: num,
  })
  .passthrough();

export const HeatmapSchema = z
  .object({
    provinces: z.array(z.string()),
    groups: z.array(z.string()),
    volume: z.array(z.array(num)),
    nilai: z.array(z.array(num)),
    cells: z.array(HeatmapCellSchema),
  })
  .passthrough();

export const OutlierSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: num,
    reason: z.string(),
  })
  .passthrough();

export const DeepDiveSchema = z
  .object({
    filters: FilterEchoSchema,
    scope: ScopeSchema,
    group_by: z.enum(["komoditas", "provinsi"]),
    scatter: z.array(ScatterPointSchema),
    medians: z.record(z.string(), num),
    quadrants: z.array(QuadrantSchema),
    heatmap: HeatmapSchema,
    outliers: z.array(OutlierSchema),
    price_stats: PriceStatsSchema,
    insights: z.array(InsightSchema),
    note: z.string(),
  })
  .passthrough();

export const ExplorerRowSchema = z
  .object({
    tahun: z.number(),
    provinsi: z.string(),
    kabupaten_kota: z.string(),
    jenis_usaha: z.string(),
    sub_sector: z.string(),
    matra: z.string(),
    wpp: z.string(),
    jenis_pembesaran: z.string(),
    jenis_perairan: z.string(),
    kelompok_ikan: z.string(),
    jenis_ikan: z.string(),
    komoditas: z.string(),
    volume_ton: num,
    nilai_rp: num,
    harga_per_kg: nullableNum,
    row_count: z.number(),
  })
  .passthrough();

export const ExplorerSchema = z
  .object({
    filters: FilterEchoSchema,
    scope: ScopeSchema,
    page: z.number(),
    page_size: z.number(),
    total: z.number(),
    total_pages: z.number(),
    sorting: z.array(z.record(z.string(), z.unknown())),
    search: z.string(),
    rows: z.array(ExplorerRowSchema),
    columns: z.array(z.record(z.string(), z.string())),
  })
  .passthrough();

export const YearCoverageSchema = z
  .object({
    tahun: z.number(),
    jenis_usaha: z.array(z.string()),
    rows: z.number(),
    volume_ton: num,
    nilai_rp: num,
  })
  .passthrough();

export const MetadataSchema = z
  .object({
    generated_at: z.string(),
    dataset_name: z.string(),
    source: z.string(),
    years: z.array(z.number()),
    default_year: z.number(),
    year_range: z.record(z.string(), z.number()).nullable(),
    coverage: z.array(YearCoverageSchema),
    provinces: z.array(z.string()),
    regencies: z.array(z.record(z.string(), z.string())),
    jenis_usaha: z.array(z.string()),
    sub_sector: z.array(z.string()),
    matra: z.array(z.string()),
    wpp: z.array(z.string()),
    jenis_pembesaran: z.array(z.string()),
    jenis_perairan: z.array(z.string()),
    kelompok_ikan: z.array(z.string()),
    jenis_ikan: z.array(z.string()),
    jenis_ikan_by_kelompok: z.record(z.string(), z.array(z.string())),
    komoditas_by_kelompok: z.record(z.string(), z.array(z.string())),
    features: z.record(z.string(), z.boolean()),
    totals: z.record(z.string(), num),
    audit: z.record(z.string(), z.unknown()),
  })
  .passthrough();

export type Insight = z.infer<typeof InsightSchema>;
export type FilterEcho = z.infer<typeof FilterEchoSchema>;
export type ScopeInfo = z.infer<typeof ScopeSchema>;
export type MetricRef = z.infer<typeof MetricRefSchema>;
export type MetricBreakdown = z.infer<typeof MetricBreakdownSchema>;
export type RankedRegion = z.infer<typeof RankedRegionSchema>;
export type RankedRegency = z.infer<typeof RankedRegencySchema>;
export type RankedCommodity = z.infer<typeof RankedCommoditySchema>;
export type MapProvince = z.infer<typeof MapProvinceSchema>;
export type OverviewResponse = z.infer<typeof OverviewSchema>;
export type BenchmarkRow = z.infer<typeof BenchmarkSchema>;
export type EfficiencyRow = z.infer<typeof EfficiencySchema>;
export type TrendRow = z.infer<typeof TrendSchema>;
export type TrendTotal = z.infer<typeof TrendTotalSchema>;
export type CoverageYear = z.infer<typeof CoverageYearSchema>;
export type SubSectorResponse = z.infer<typeof SubSectorSchema>;
export type TreemapNode = z.infer<typeof TreemapNodeSchema>;
export type PriceStats = z.infer<typeof PriceStatsSchema>;
export type PriceEfficiencyRow = z.infer<typeof PriceEfficiencySchema>;
export type RankGapRow = z.infer<typeof RankGapSchema>;
export type CommoditiesResponse = z.infer<typeof CommoditiesSchema>;
export type DisparityMetric = z.infer<typeof DisparityMetricSchema>;
export type DisparityBlock = z.infer<typeof DisparitySchema>;
export type SelectedProvince = z.infer<typeof SelectedProvinceSchema>;
export type RegionalResponse = z.infer<typeof RegionalSchema>;
export type ScatterPoint = z.infer<typeof ScatterPointSchema>;
export type QuadrantSummary = z.infer<typeof QuadrantSchema>;
export type HeatmapCell = z.infer<typeof HeatmapCellSchema>;
export type HeatmapBlock = z.infer<typeof HeatmapSchema>;
export type OutlierRow = z.infer<typeof OutlierSchema>;
export type DeepDiveResponse = z.infer<typeof DeepDiveSchema>;
export type ExplorerRow = z.infer<typeof ExplorerRowSchema>;
export type ExplorerResponse = z.infer<typeof ExplorerSchema>;
export type Metadata = z.infer<typeof MetadataSchema>;
