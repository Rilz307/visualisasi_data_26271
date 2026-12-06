"""Pydantic v2 response models for the KKP intelligence API."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


Tone = Literal["info", "positive", "warning", "neutral"]


class Insight(BaseModel):
    id: str
    tone: Tone = "info"
    title: str
    text: str
    metric: str | None = None


class FilterEcho(BaseModel):
    tahun: int | None = None
    tahun_label: str
    provinsi: list[str] = Field(default_factory=list)
    kabupaten: list[str] = Field(default_factory=list)
    jenis_usaha: list[str] = Field(default_factory=list)
    sub_sector: list[str] = Field(default_factory=list)
    matra: list[str] = Field(default_factory=list)
    kelompok: list[str] = Field(default_factory=list)
    jenis_ikan: list[str] = Field(default_factory=list)


class ScopeInfo(BaseModel):
    tahun: int | None
    tahun_label: str
    is_all_years: bool
    row_count: int
    province_count: int
    regency_count: int
    sector_count: int
    commodity_count: int
    group_count: int
    year_range: list[int] = Field(default_factory=list)


class MetricRef(BaseModel):
    key: str
    label: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0


class MetricBreakdown(BaseModel):
    key: str
    label: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    rows: int = 0


class RankedRegion(BaseModel):
    provinsi: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    rank_volume: int = 0
    rank_nilai: int = 0
    kabupaten_count: int = 0
    top_komoditas: str = ""
    top_kelompok: str = ""


class RankedRegency(BaseModel):
    provinsi: str
    kabupaten_kota: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    rank_volume: int = 0
    rank_nilai: int = 0
    top_komoditas: str = ""
    top_kelompok: str = ""


class RankedCommodity(BaseModel):
    komoditas: str
    kelompok_ikan: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    rank_volume: int = 0
    rank_nilai: int = 0
    has_species_detail: bool = False


class MapProvince(BaseModel):
    provinsi: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    top_komoditas: str = ""


class KPIBlock(BaseModel):
    total_volume_ton: float
    total_nilai_rp: float
    harga_per_kg: float | None = None
    provinsi_count: int
    kabupaten_count: int
    sector_count: int
    top_provinsi: MetricRef | None = None
    top_komoditas: MetricRef | None = None
    volume_yoy_pct: float | None = None
    nilai_yoy_pct: float | None = None
    yoy_reference_year: int | None = None
    yoy_note: str | None = None


class CompositionBlock(BaseModel):
    jenis_usaha: list[MetricBreakdown] = Field(default_factory=list)
    sub_sector: list[MetricBreakdown] = Field(default_factory=list)
    matra: list[MetricBreakdown] = Field(default_factory=list)


class OverviewResponse(BaseModel):
    filters: FilterEcho
    scope: ScopeInfo
    kpis: KPIBlock
    composition: CompositionBlock
    top_provinces: list[RankedRegion] = Field(default_factory=list)
    top_commodities: list[RankedCommodity] = Field(default_factory=list)
    map: list[MapProvince] = Field(default_factory=list)
    insights: list[Insight] = Field(default_factory=list)
    coverage_note: str = ""


class BenchmarkRow(BaseModel):
    jenis_usaha: str
    sub_sector: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    provinsi_count: int = 0
    komoditas_count: int = 0


class EfficiencyRow(BaseModel):
    key: str
    label: str
    sub_sector: str = ""
    matra: str = ""
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None


class TrendRow(BaseModel):
    tahun: int
    jenis_usaha: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None


class TrendTotal(BaseModel):
    tahun: int
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    sector_count: int = 0


class CoverageYear(BaseModel):
    tahun: int
    sectors: list[str] = Field(default_factory=list)
    complete: bool = False


class SubSectorResponse(BaseModel):
    filters: FilterEcho
    scope: ScopeInfo
    by_jenis_usaha: list[MetricBreakdown] = Field(default_factory=list)
    by_sub_sector: list[MetricBreakdown] = Field(default_factory=list)
    by_matra: list[MetricBreakdown] = Field(default_factory=list)
    benchmark: list[BenchmarkRow] = Field(default_factory=list)
    efficiency: list[EfficiencyRow] = Field(default_factory=list)
    trend: list[TrendRow] = Field(default_factory=list)
    trend_totals: list[TrendTotal] = Field(default_factory=list)
    coverage: list[CoverageYear] = Field(default_factory=list)
    insights: list[Insight] = Field(default_factory=list)
    trend_note: str = ""


class TreemapNode(BaseModel):
    id: str
    label: str
    parent: str = ""
    level: int = 1
    kelompok_ikan: str = ""
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    aggregated: bool = False


class PriceStats(BaseModel):
    median: float | None = None
    p25: float | None = None
    p75: float | None = None
    p90: float | None = None
    min_volume_ton: float
    method: str


class PriceEfficiencyRow(BaseModel):
    komoditas: str
    kelompok_ikan: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    rank: int = 0


class RankGapRow(BaseModel):
    komoditas: str
    kelompok_ikan: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    rank_volume: int
    rank_nilai: int
    gap: int
    direction: Literal["volume_heavy", "value_heavy"]


class CommoditiesResponse(BaseModel):
    filters: FilterEcho
    scope: ScopeInfo
    treemap: list[TreemapNode] = Field(default_factory=list)
    top_volume: list[RankedCommodity] = Field(default_factory=list)
    top_nilai: list[RankedCommodity] = Field(default_factory=list)
    price_efficiency: list[PriceEfficiencyRow] = Field(default_factory=list)
    price_stats: PriceStats
    rank_gaps: list[RankGapRow] = Field(default_factory=list)
    insights: list[Insight] = Field(default_factory=list)
    note: str = ""


class LorenzPoint(BaseModel):
    rank: int
    share: float
    cumulative_share: float


class DisparityMetric(BaseModel):
    gini: float
    hhi: float
    top5_share: float
    top10_share: float
    count: int
    lorenz: list[LorenzPoint] = Field(default_factory=list)


class DisparityBlock(BaseModel):
    volume: DisparityMetric
    nilai: DisparityMetric


class SelectedProvince(BaseModel):
    provinsi: str
    kabupaten_count: int
    top_komoditas: str
    top_kelompok: str
    commodities: list[RankedCommodity] = Field(default_factory=list)
    regencies: list[RankedRegency] = Field(default_factory=list)


class RegionalResponse(BaseModel):
    filters: FilterEcho
    scope: ScopeInfo
    provinces: list[RankedRegion] = Field(default_factory=list)
    kabupaten: list[RankedRegency] = Field(default_factory=list)
    map: list[MapProvince] = Field(default_factory=list)
    disparity: DisparityBlock
    selected_province: SelectedProvince | None = None
    insights: list[Insight] = Field(default_factory=list)


class ScatterPoint(BaseModel):
    key: str
    label: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_volume: float = 0.0
    share_nilai: float = 0.0
    dimension: str = ""
    quadrant: Literal[
        "high_volume_high_value",
        "low_volume_high_value",
        "high_volume_low_value",
        "low_volume_low_value",
    ]
    provinsi: str = ""
    kelompok_ikan: str = ""


class QuadrantSummary(BaseModel):
    quadrant: str
    label: str
    count: int
    volume_ton: float
    nilai_rp: float
    share_volume: float = 0.0
    share_nilai: float = 0.0


class HeatmapCell(BaseModel):
    provinsi: str
    kelompok_ikan: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    share_row_volume: float = 0.0
    share_row_nilai: float = 0.0


class HeatmapBlock(BaseModel):
    provinces: list[str] = Field(default_factory=list)
    groups: list[str] = Field(default_factory=list)
    volume: list[list[float]] = Field(default_factory=list)
    nilai: list[list[float]] = Field(default_factory=list)
    cells: list[HeatmapCell] = Field(default_factory=list)


class OutlierRow(BaseModel):
    key: str
    label: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float
    reason: str


class DeepDiveResponse(BaseModel):
    filters: FilterEcho
    scope: ScopeInfo
    group_by: Literal["komoditas", "provinsi"]
    scatter: list[ScatterPoint] = Field(default_factory=list)
    medians: dict[str, float]
    quadrants: list[QuadrantSummary] = Field(default_factory=list)
    heatmap: HeatmapBlock
    outliers: list[OutlierRow] = Field(default_factory=list)
    price_stats: PriceStats
    insights: list[Insight] = Field(default_factory=list)
    note: str = ""


class ExplorerRow(BaseModel):
    tahun: int
    provinsi: str
    kabupaten_kota: str
    jenis_usaha: str
    sub_sector: str
    matra: str
    wpp: str
    jenis_pembesaran: str
    jenis_perairan: str
    kelompok_ikan: str
    jenis_ikan: str
    komoditas: str
    volume_ton: float
    nilai_rp: float
    harga_per_kg: float | None = None
    row_count: int = 1


class ExplorerResponse(BaseModel):
    filters: FilterEcho
    scope: ScopeInfo
    page: int
    page_size: int
    total: int
    total_pages: int
    sorting: list[dict[str, Any]] = Field(default_factory=list)
    search: str = ""
    rows: list[ExplorerRow] = Field(default_factory=list)
    columns: list[dict[str, str]] = Field(default_factory=list)


class YearCoverage(BaseModel):
    tahun: int
    jenis_usaha: list[str] = Field(default_factory=list)
    rows: int
    volume_ton: float
    nilai_rp: float


class MetadataResponse(BaseModel):
    generated_at: str = ""
    dataset_name: str
    source: str
    years: list[int] = Field(default_factory=list)
    default_year: int
    year_range: dict[str, int] | None = None
    coverage: list[YearCoverage] = Field(default_factory=list)
    provinces: list[str] = Field(default_factory=list)
    regencies: list[dict[str, str]] = Field(default_factory=list)
    jenis_usaha: list[str] = Field(default_factory=list)
    sub_sector: list[str] = Field(default_factory=list)
    matra: list[str] = Field(default_factory=list)
    wpp: list[str] = Field(default_factory=list)
    jenis_pembesaran: list[str] = Field(default_factory=list)
    jenis_perairan: list[str] = Field(default_factory=list)
    kelompok_ikan: list[str] = Field(default_factory=list)
    jenis_ikan: list[str] = Field(default_factory=list)
    jenis_ikan_by_kelompok: dict[str, list[str]] = Field(default_factory=dict)
    komoditas_by_kelompok: dict[str, list[str]] = Field(default_factory=dict)
    features: dict[str, bool] = Field(default_factory=dict)
    totals: dict[str, float] = Field(default_factory=dict)
    audit: dict[str, Any] = Field(default_factory=dict)


class AuditResponse(BaseModel):
    audit: dict[str, Any]


class HealthResponse(BaseModel):
    status: str
    dataset_loaded: bool
    rows: int
    years: list[int]
    version: str
