"""Pandas/NumPy analytical engine for the KKP fisheries dashboard.

All figures returned by this module are computed from the cleaned KKP dataset.
No sample or fallback values are generated: when a filter combination is empty,
the endpoints return empty collections and the frontend renders an empty state.
"""

from __future__ import annotations

import json
import math
import re
import threading
from collections import OrderedDict
from dataclasses import dataclass, replace
from typing import Any, Callable, Iterable, Sequence

import numpy as np
import pandas as pd

from app.core.config import (
    AUDIT_JSON,
    CACHE_SIZE,
    CLEAN_PARQUET,
    MAX_PAGE_SIZE,
    PRICE_MIN_VOLUME_ABS,
    PRICE_MIN_VOLUME_SHARE,
)
from app.etl.cleaner import normalize_dimension, normalize_province
from app.models.schemas import (
    BenchmarkRow,
    CommoditiesResponse,
    CoverageYear,
    DeepDiveResponse,
    DisparityBlock,
    DisparityMetric,
    EfficiencyRow,
    ExplorerResponse,
    ExplorerRow,
    FilterEcho,
    HeatmapBlock,
    HeatmapCell,
    Insight,
    KPIBlock,
    LorenzPoint,
    MapProvince,
    MetadataResponse,
    MetricBreakdown,
    MetricRef,
    OutlierRow,
    OverviewResponse,
    PriceEfficiencyRow,
    PriceStats,
    QuadrantSummary,
    RankGapRow,
    RankedCommodity,
    RankedRegion,
    RankedRegency,
    RegionalResponse,
    ScopeInfo,
    ScatterPoint,
    SelectedProvince,
    SubSectorResponse,
    TreemapNode,
    TrendRow,
    TrendTotal,
    YearCoverage,
)

STRING_COLUMNS = [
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
    "source_file",
    "source_dataset",
]

SECTOR_ORDER = ["Tangkap Laut", "Tangkap Perairan Darat", "Budi Daya Pembesaran"]
MATRA_ORDER = ["Laut", "Payau", "Tawar"]

EXPLORER_COLUMNS = [
    {"key": "tahun", "label": "Tahun", "type": "number"},
    {"key": "provinsi", "label": "Provinsi", "type": "text"},
    {"key": "kabupaten_kota", "label": "Kabupaten/Kota", "type": "text"},
    {"key": "jenis_usaha", "label": "Jenis Usaha", "type": "text"},
    {"key": "sub_sector", "label": "Sub-sektor", "type": "text"},
    {"key": "matra", "label": "Matra", "type": "text"},
    {"key": "wpp", "label": "WPP", "type": "text"},
    {"key": "jenis_pembesaran", "label": "Jenis Pembesaran", "type": "text"},
    {"key": "jenis_perairan", "label": "Jenis Perairan", "type": "text"},
    {"key": "kelompok_ikan", "label": "Kelompok Ikan", "type": "text"},
    {"key": "jenis_ikan", "label": "Jenis Ikan", "type": "text"},
    {"key": "komoditas", "label": "Komoditas", "type": "text"},
    {"key": "volume_ton", "label": "Volume (Ton)", "type": "number"},
    {"key": "nilai_rp", "label": "Nilai (Rp)", "type": "number"},
    {"key": "harga_per_kg", "label": "Rp/kg", "type": "number"},
]

SORTABLE = {column["key"] for column in EXPLORER_COLUMNS}
SEARCHABLE = [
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
]


def _f(value: Any) -> float | None:
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(number) or math.isinf(number):
        return None
    return number


def _r(value: Any, digits: int = 4) -> float:
    number = _f(value)
    return round(number, digits) if number is not None else 0.0


def _i(value: Any) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def _price(volume: float, value: float) -> float | None:
    if not volume or volume <= 0:
        return None
    return value / (volume * 1000.0)


def _share(part: float, total: float) -> float:
    if not total:
        return 0.0
    return part / total


def _fmt_number(value: float, digits: int = 0) -> str:
    if digits:
        return f"{value:,.{digits}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{value:,.0f}".replace(",", ".")


def _fmt_ton(value: float) -> str:
    if abs(value) >= 1_000_000:
        return f"{_fmt_number(value / 1_000_000, 2)} juta ton"
    if abs(value) >= 1_000:
        return f"{_fmt_number(value / 1_000, 1)} ribu ton"
    return f"{_fmt_number(value, 0)} ton"


def _fmt_rupiah(value: float) -> str:
    if abs(value) >= 1_000_000_000_000:
        return f"Rp {_fmt_number(value / 1_000_000_000_000, 2)} T"
    if abs(value) >= 1_000_000_000:
        return f"Rp {_fmt_number(value / 1_000_000_000, 2)} M"
    if abs(value) >= 1_000_000:
        return f"Rp {_fmt_number(value / 1_000_000, 1)} Jt"
    return f"Rp {_fmt_number(value, 0)}"


def _fmt_pct(value: float, digits: int = 1) -> str:
    return f"{_fmt_number(value * 100, digits)}%"


def _fmt_price(value: float | None) -> str:
    if value is None:
        return "n/a"
    return f"Rp {_fmt_number(value, 0)}/kg"


def _label_province(name: str) -> str:
    return name.replace("DAERAH ISTIMEWA YOGYAKARTA", "DI Yogyakarta").title()


def _display_value(value: str) -> str:
    value = str(value)
    if value.isupper() and value not in {"DKI JAKARTA", "DI YOGYAKARTA"}:
        return value.title()
    return value


@dataclass(frozen=True)
class FilterSpec:
    tahun: int | None = None
    provinsi: tuple[str, ...] = ()
    kabupaten: tuple[str, ...] = ()
    jenis_usaha: tuple[str, ...] = ()
    sub_sector: tuple[str, ...] = ()
    matra: tuple[str, ...] = ()
    kelompok: tuple[str, ...] = ()
    jenis_ikan: tuple[str, ...] = ()

    def echo(self, year_range: Sequence[int]) -> FilterEcho:
        if self.tahun is None:
            years = sorted(set(year_range))
            label = (
                f"Semua tahun ({years[0]}–{years[-1]})"
                if years
                else "Semua tahun"
            )
        else:
            label = str(self.tahun)
        return FilterEcho(
            tahun=self.tahun,
            tahun_label=label,
            provinsi=list(self.provinsi),
            kabupaten=list(self.kabupaten),
            jenis_usaha=list(self.jenis_usaha),
            sub_sector=list(self.sub_sector),
            matra=list(self.matra),
            kelompok=list(self.kelompok),
            jenis_ikan=list(self.jenis_ikan),
        )


class DataStore:
    """Loads the cleaned Parquet once and provides cached analytical results."""

    def __init__(self) -> None:
        self._df: pd.DataFrame | None = None
        self._audit: dict[str, Any] | None = None
        self._cache: OrderedDict[tuple[Any, ...], Any] = OrderedDict()
        self._lock = threading.RLock()
        self._lookups: dict[str, dict[str, str]] = {}

    # ------------------------------------------------------------------
    # Loading / cache helpers
    # ------------------------------------------------------------------
    def load(self, force: bool = False) -> pd.DataFrame:
        with self._lock:
            if self._df is not None and not force:
                return self._df
            if force or not CLEAN_PARQUET.exists():
                from app.etl.cleaner import run_etl

                run_etl()
            df = pd.read_parquet(CLEAN_PARQUET)
            for column in STRING_COLUMNS:
                df[column] = df[column].astype(str).replace("nan", "")
            df["tahun"] = df["tahun"].astype(int)
            df["volume_ton"] = pd.to_numeric(df["volume_ton"], errors="coerce").fillna(0.0)
            df["nilai_rp"] = pd.to_numeric(df["nilai_rp"], errors="coerce").fillna(0.0)
            df["harga_per_kg"] = np.where(
                df["volume_ton"] > 0,
                df["nilai_rp"] / (df["volume_ton"] * 1000.0),
                np.nan,
            )
            self._df = df
            self._cache.clear()
            if AUDIT_JSON.exists():
                self._audit = json.loads(AUDIT_JSON.read_text(encoding="utf-8"))
            else:
                self._audit = {}
            self._build_lookups()
            return self._df

    def _build_lookups(self) -> None:
        df = self._df
        assert df is not None
        self._lookups = {}
        for column in (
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
        ):
            values = {
                str(value).strip().upper(): str(value)
                for value in df[column].dropna().unique()
                if str(value).strip()
            }
            self._lookups[column] = values

    @property
    def df(self) -> pd.DataFrame:
        return self.load()

    @property
    def audit(self) -> dict[str, Any]:
        self.load()
        return self._audit or {}

    @property
    def default_year(self) -> int:
        years = self.years
        if 2025 in years:
            return 2025
        return max(years) if years else 0

    @property
    def years(self) -> list[int]:
        return sorted(int(y) for y in self.df["tahun"].unique().tolist())

    def _cached(self, key: tuple[Any, ...], builder: Callable[[], Any]) -> Any:
        with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
                return self._cache[key]
        result = builder()
        with self._lock:
            self._cache[key] = result
            self._cache.move_to_end(key)
            while len(self._cache) > CACHE_SIZE:
                self._cache.popitem(last=False)
        return result

    # ------------------------------------------------------------------
    # Filtering
    # ------------------------------------------------------------------
    def _canonical(self, column: str, raw: str | None) -> tuple[str, ...]:
        if raw is None:
            return ()
        text = str(raw).strip()
        if not text or text.lower() in {"all", "semua", "*"}:
            return ()
        lookup = self._lookups.get(column, {})
        values: list[str] = []
        # The frontend uses '|' so that commodity labels containing a comma
        # (there is one in the KKP species list) survive the trip intact.
        separator = "|" if "|" in text else ","
        for part in re.split(rf"\s*{re.escape(separator)}\s*", text):
            part = part.strip()
            if not part:
                continue
            if column == "provinsi":
                canonical = normalize_province(part)
            else:
                canonical = lookup.get(part.upper(), part)
            if canonical and canonical not in values:
                values.append(canonical)
        return tuple(values)

    def parse_filters(
        self,
        *,
        tahun: str | int | None = None,
        provinsi: str | None = None,
        kabupaten: str | None = None,
        jenis_usaha: str | None = None,
        sub_sector: str | None = None,
        matra: str | None = None,
        kelompok: str | None = None,
        jenis_ikan: str | None = None,
    ) -> FilterSpec:
        if tahun is None or str(tahun).strip() == "":
            year: int | None = self.default_year
        elif str(tahun).strip().lower() in {"all", "semua", "*"}:
            year = None
        else:
            match = re.search(r"\d{4}", str(tahun))
            year = int(match.group(0)) if match else self.default_year
        return FilterSpec(
            tahun=year,
            provinsi=self._canonical("provinsi", provinsi),
            kabupaten=self._canonical("kabupaten_kota", kabupaten),
            jenis_usaha=self._canonical("jenis_usaha", jenis_usaha),
            sub_sector=self._canonical("sub_sector", sub_sector),
            matra=self._canonical("matra", matra),
            kelompok=self._canonical("kelompok_ikan", kelompok),
            jenis_ikan=self._canonical("jenis_ikan", jenis_ikan),
        )

    def filtered(self, spec: FilterSpec, *, ignore_year: bool = False) -> pd.DataFrame:
        df = self.df
        if not ignore_year and spec.tahun is not None:
            df = df[df["tahun"] == spec.tahun]
        filters = {
            "provinsi": spec.provinsi,
            "kabupaten_kota": spec.kabupaten,
            "jenis_usaha": spec.jenis_usaha,
            "sub_sector": spec.sub_sector,
            "matra": spec.matra,
            "kelompok_ikan": spec.kelompok,
            "jenis_ikan": spec.jenis_ikan,
        }
        for column, values in filters.items():
            if values:
                df = df[df[column].isin(values)]
        return df

    def _scope(self, df: pd.DataFrame, spec: FilterSpec) -> ScopeInfo:
        if df.empty:
            return ScopeInfo(
                tahun=spec.tahun,
                tahun_label="Semua tahun" if spec.tahun is None else str(spec.tahun),
                is_all_years=spec.tahun is None,
                row_count=0,
                province_count=0,
                regency_count=0,
                sector_count=0,
                commodity_count=0,
                group_count=0,
                year_range=[],
            )
        years = sorted(int(y) for y in df["tahun"].unique().tolist())
        return ScopeInfo(
            tahun=spec.tahun,
            tahun_label="Semua tahun" if spec.tahun is None else str(spec.tahun),
            is_all_years=spec.tahun is None,
            row_count=int(len(df)),
            province_count=int(df["provinsi"].nunique()),
            regency_count=int(
                df.loc[df["kabupaten_kota"] != "", "kabupaten_kota"].nunique()
            ),
            sector_count=int(df["jenis_usaha"].nunique()),
            commodity_count=int(df["komoditas"].nunique()),
            group_count=int(df["kelompok_ikan"].nunique()),
            year_range=years,
        )

    # ------------------------------------------------------------------
    # Aggregation helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _agg(df: pd.DataFrame, dims: list[str]) -> pd.DataFrame:
        if df.empty:
            return pd.DataFrame(columns=dims + ["volume_ton", "nilai_rp", "rows"])
        return (
            df.groupby(dims, observed=True, dropna=False)
            .agg(
                volume_ton=("volume_ton", "sum"),
                nilai_rp=("nilai_rp", "sum"),
                rows=("row_count", "sum"),
            )
            .reset_index()
        )

    @staticmethod
    def _add_derived(
        agg: pd.DataFrame, total_volume: float, total_value: float
    ) -> pd.DataFrame:
        out = agg.copy()
        out["volume_ton"] = pd.to_numeric(out["volume_ton"], errors="coerce").fillna(0.0)
        out["nilai_rp"] = pd.to_numeric(out["nilai_rp"], errors="coerce").fillna(0.0)
        out["harga_per_kg"] = np.where(
            out["volume_ton"] > 0,
            out["nilai_rp"] / (out["volume_ton"] * 1000.0),
            np.nan,
        )
        out["share_volume"] = np.where(
            total_volume > 0, out["volume_ton"] / total_volume, 0.0
        )
        out["share_nilai"] = np.where(
            total_value > 0, out["nilai_rp"] / total_value, 0.0
        )
        return out

    @staticmethod
    def _top_map(df: pd.DataFrame, group_col: str, metric: str = "volume_ton") -> dict[str, str]:
        if df.empty:
            return {}
        grouped = (
            df.groupby([group_col, "komoditas"], observed=True, dropna=False)[metric]
            .sum()
            .reset_index()
        )
        if grouped.empty:
            return {}
        idx = grouped.groupby(group_col, observed=True)[metric].idxmax()
        return {
            str(row[group_col]): str(row["komoditas"])
            for _, row in grouped.loc[idx].iterrows()
        }

    @staticmethod
    def _rank(series: pd.Series) -> pd.Series:
        return series.rank(method="min", ascending=False).astype(int)

    @staticmethod
    def _metric_breakdown(
        agg: pd.DataFrame, label_col: str
    ) -> list[MetricBreakdown]:
        rows: list[MetricBreakdown] = []
        for row in agg.itertuples(index=False):
            label = str(getattr(row, label_col))
            rows.append(
                MetricBreakdown(
                    key=label,
                    label=label,
                    volume_ton=_r(row.volume_ton),
                    nilai_rp=_r(row.nilai_rp, 2),
                    harga_per_kg=_f(row.harga_per_kg),
                    share_volume=_r(row.share_volume, 6),
                    share_nilai=_r(row.share_nilai, 6),
                    rows=_i(row.rows),
                )
            )
        return rows

    def _price_threshold(self, total_volume: float) -> float:
        return max(PRICE_MIN_VOLUME_ABS, total_volume * PRICE_MIN_VOLUME_SHARE)

    def _price_stats(self, prices: pd.Series, min_volume: float) -> PriceStats:
        clean = prices.replace([np.inf, -np.inf], np.nan).dropna()
        if clean.empty:
            return PriceStats(
                median=None,
                p25=None,
                p75=None,
                p90=None,
                min_volume_ton=round(min_volume, 4),
                method="Harga per kg pada unit dengan volume di atas ambang minimum.",
            )
        return PriceStats(
            median=_f(clean.quantile(0.5)),
            p25=_f(clean.quantile(0.25)),
            p75=_f(clean.quantile(0.75)),
            p90=_f(clean.quantile(0.90)),
            min_volume_ton=round(min_volume, 4),
            method="Harga per kg pada unit dengan volume di atas ambang minimum.",
        )

    @staticmethod
    def _year_coverage(df: pd.DataFrame) -> list[CoverageYear]:
        if df.empty:
            return []
        grouped = (
            df.groupby("tahun", observed=True)["jenis_usaha"]
            .agg(lambda values: sorted(set(str(value) for value in values)))
            .reset_index()
        )
        coverage: list[CoverageYear] = []
        for row in grouped.itertuples(index=False):
            sectors = [sector for sector in SECTOR_ORDER if sector in row.jenis_usaha]
            coverage.append(
                CoverageYear(
                    tahun=int(row.tahun),
                    sectors=sectors,
                    complete=len(sectors) == len(SECTOR_ORDER),
                )
            )
        return coverage

    @staticmethod
    def _coverage_note(spec: FilterSpec, df: pd.DataFrame) -> str:
        if df.empty:
            return ""
        if spec.jenis_usaha or spec.sub_sector:
            return ""
        sectors = set(df["jenis_usaha"].astype(str).unique())
        missing = [sector for sector in SECTOR_ORDER if sector not in sectors]
        if spec.tahun is not None and missing:
            return (
                f"Tahun {spec.tahun} tidak mencakup seluruh sub-sektor. "
                f"Belum tersedia: {', '.join(missing)}. Angka tidak dibandingkan "
                "secara apple-to-apple dengan tahun yang cakupannya lengkap."
            )
        return ""

    # ------------------------------------------------------------------
    # Metadata
    # ------------------------------------------------------------------
    def metadata(self) -> MetadataResponse:
        def build() -> MetadataResponse:
            df = self.df
            audit = self.audit
            coverage = (
                df.groupby(["tahun", "jenis_usaha"], observed=True)
                .agg(
                    rows=("row_count", "sum"),
                    volume_ton=("volume_ton", "sum"),
                    nilai_rp=("nilai_rp", "sum"),
                )
                .reset_index()
            )
            by_year: dict[int, dict[str, Any]] = {}
            for row in coverage.itertuples(index=False):
                bucket = by_year.setdefault(
                    int(row.tahun),
                    {"tahun": int(row.tahun), "jenis_usaha": [], "rows": 0, "volume_ton": 0.0, "nilai_rp": 0.0},
                )
                bucket["jenis_usaha"].append(str(row.jenis_usaha))
                bucket["rows"] += _i(row.rows)
                bucket["volume_ton"] += _r(row.volume_ton)
                bucket["nilai_rp"] += _r(row.nilai_rp, 2)
            coverage_rows = [
                YearCoverage(
                    tahun=item["tahun"],
                    jenis_usaha=[sector for sector in SECTOR_ORDER if sector in item["jenis_usaha"]],
                    rows=item["rows"],
                    volume_ton=_r(item["volume_ton"]),
                    nilai_rp=_r(item["nilai_rp"], 2),
                )
                for item in sorted(by_year.values(), key=lambda entry: entry["tahun"])
            ]

            regencies = (
                df.loc[df["kabupaten_kota"] != "", ["provinsi", "kabupaten_kota"]]
                .drop_duplicates()
                .sort_values(["provinsi", "kabupaten_kota"])
            )
            jenis_ikan_by_kelompok: dict[str, list[str]] = {}
            komoditas_by_kelompok: dict[str, list[str]] = {}
            for group, subset in df.groupby("kelompok_ikan", observed=True):
                species = sorted(
                    value
                    for value in subset["jenis_ikan"].astype(str).unique().tolist()
                    if value
                )
                commodities = sorted(
                    value
                    for value in subset["komoditas"].astype(str).unique().tolist()
                    if value
                )
                if species:
                    jenis_ikan_by_kelompok[str(group)] = species
                komoditas_by_kelompok[str(group)] = commodities

            def values(column: str) -> list[str]:
                return sorted(
                    str(value)
                    for value in df[column].astype(str).unique().tolist()
                    if value and value != "nan"
                )

            years = self.years
            return MetadataResponse(
                generated_at=str(audit.get("generated_at", "")),
                dataset_name=str(
                    audit.get("dataset", {}).get(
                        "name", "Data Statistik Produksi Perikanan KKP"
                    )
                ),
                source=str(
                    audit.get("dataset", {}).get(
                        "source", "Portal Data Kementerian Kelautan dan Perikanan (KKP)"
                    )
                ),
                years=years,
                default_year=self.default_year,
                year_range={"min": years[0], "max": years[-1]} if years else None,
                coverage=coverage_rows,
                provinces=values("provinsi"),
                regencies=[
                    {
                        "provinsi": str(row.provinsi),
                        "kabupaten_kota": str(row.kabupaten_kota),
                    }
                    for row in regencies.itertuples(index=False)
                ],
                jenis_usaha=values("jenis_usaha"),
                sub_sector=values("sub_sector"),
                matra=values("matra"),
                wpp=values("wpp"),
                jenis_pembesaran=values("jenis_pembesaran"),
                jenis_perairan=values("jenis_perairan"),
                kelompok_ikan=values("kelompok_ikan"),
                jenis_ikan=values("jenis_ikan"),
                jenis_ikan_by_kelompok=jenis_ikan_by_kelompok,
                komoditas_by_kelompok=komoditas_by_kelompok,
                features={
                    "has_jenis_ikan_detail": bool(len(values("jenis_ikan"))),
                    "has_matra": bool(len(values("matra"))),
                    "has_wpp": bool(len(values("wpp"))),
                    "has_jenis_pembesaran": bool(len(values("jenis_pembesaran"))),
                    "has_jenis_perairan": bool(len(values("jenis_perairan"))),
                    "multi_year": len(years) > 1,
                },
                totals={
                    "rows": float(len(df)),
                    "volume_ton": _r(df["volume_ton"].sum()),
                    "nilai_rp": _r(df["nilai_rp"].sum(), 2),
                },
                audit=audit,
            )

        return self._cached(("metadata",), build)

    # ------------------------------------------------------------------
    # Overview
    # ------------------------------------------------------------------
    def overview(self, spec: FilterSpec) -> OverviewResponse:
        def build() -> OverviewResponse:
            df = self.filtered(spec)
            total_volume = _r(df["volume_ton"].sum()) if not df.empty else 0.0
            total_value = _r(df["nilai_rp"].sum(), 2) if not df.empty else 0.0
            scope = self._scope(df, spec)
            filters = spec.echo(self.years)

            prov = self._agg(df, ["provinsi"])
            prov["kabupaten_count"] = (
                df.loc[df["kabupaten_kota"] != ""]
                .groupby("provinsi", observed=True)["kabupaten_kota"]
                .nunique()
                .reindex(prov["provinsi"])
                .fillna(0)
                .astype(int)
                .values
                if not prov.empty
                else []
            )
            prov["top_komoditas"] = (
                prov["provinsi"].map(self._top_map(df, "provinsi", "volume_ton")).fillna("")
                if not prov.empty
                else []
            )
            prov = self._add_derived(prov, total_volume, total_value)
            if not prov.empty:
                prov["rank_volume"] = self._rank(prov["volume_ton"])
                prov["rank_nilai"] = self._rank(prov["nilai_rp"])
                prov = prov.sort_values("volume_ton", ascending=False).reset_index(drop=True)

            kom = self._agg(df, ["komoditas", "kelompok_ikan"])
            kom = self._add_derived(kom, total_volume, total_value)
            if not kom.empty:
                kom["rank_volume"] = self._rank(kom["volume_ton"])
                kom["rank_nilai"] = self._rank(kom["nilai_rp"])
                kom["has_species_detail"] = kom["komoditas"].isin(
                    set(
                        df.loc[
                            df["jenis_ikan"].astype(str).str.len() > 0, "komoditas"
                        ].unique()
                    )
                )
                kom = kom.sort_values("volume_ton", ascending=False).reset_index(drop=True)

            # Union of the top 15 by volume and by value so that the metric
            # switcher never needs a second request to show value leaders.
            def union_top(frame: pd.DataFrame, limit: int = 15) -> pd.DataFrame:
                if frame.empty:
                    return frame
                a = frame.nlargest(limit, "volume_ton")
                b = frame.nlargest(limit, "nilai_rp")
                return (
                    pd.concat([a, b])
                    .drop_duplicates(subset=["provinsi"] if "provinsi" in frame.columns else ["komoditas", "kelompok_ikan"])
                    .sort_values("volume_ton", ascending=False)
                )

            top_prov = union_top(prov, 15)
            top_kom = union_top(kom, 15)
            map_rows = prov if not prov.empty else pd.DataFrame()

            composition = {
                "jenis_usaha": self._metric_breakdown(
                    self._add_derived(
                        self._agg(df, ["jenis_usaha"]).rename(columns={"jenis_usaha": "label"}),
                        total_volume,
                        total_value,
                    ),
                    "label",
                ),
                "sub_sector": self._metric_breakdown(
                    self._add_derived(
                        self._agg(df, ["sub_sector"]).rename(columns={"sub_sector": "label"}),
                        total_volume,
                        total_value,
                    ),
                    "label",
                ),
                "matra": self._metric_breakdown(
                    self._add_derived(
                        self._agg(df, ["matra"]).rename(columns={"matra": "label"}),
                        total_volume,
                        total_value,
                    ),
                    "label",
                ),
            }

            top_provinsi_ref = None
            if not prov.empty:
                first = prov.sort_values("volume_ton", ascending=False).iloc[0]
                top_provinsi_ref = MetricRef(
                    key=str(first["provinsi"]),
                    label=_label_province(str(first["provinsi"])),
                    volume_ton=_r(first["volume_ton"]),
                    nilai_rp=_r(first["nilai_rp"], 2),
                    harga_per_kg=_f(first["harga_per_kg"]),
                    share_volume=_r(first["share_volume"], 6),
                    share_nilai=_r(first["share_nilai"], 6),
                )
            top_komoditas_ref = None
            if not kom.empty:
                first = kom.sort_values("volume_ton", ascending=False).iloc[0]
                top_komoditas_ref = MetricRef(
                    key=str(first["komoditas"]),
                    label=str(first["komoditas"]),
                    volume_ton=_r(first["volume_ton"]),
                    nilai_rp=_r(first["nilai_rp"], 2),
                    harga_per_kg=_f(first["harga_per_kg"]),
                    share_volume=_r(first["share_volume"], 6),
                    share_nilai=_r(first["share_nilai"], 6),
                )

            yoy_volume = yoy_value = None
            yoy_year = None
            yoy_note = None
            if spec.tahun is not None and not df.empty:
                prev_spec = replace(spec, tahun=spec.tahun - 1)
                prev = self.filtered(prev_spec)
                if not prev.empty:
                    prev_volume = float(prev["volume_ton"].sum())
                    prev_value = float(prev["nilai_rp"].sum())
                    if prev_volume > 0:
                        yoy_volume = (total_volume - prev_volume) / prev_volume
                    if prev_value > 0:
                        yoy_value = (total_value - prev_value) / prev_value
                    yoy_year = spec.tahun - 1
                    current_sectors = set(df["jenis_usaha"].astype(str).unique())
                    previous_sectors = set(prev["jenis_usaha"].astype(str).unique())
                    if current_sectors != previous_sectors:
                        missing = sorted(current_sectors - previous_sectors)
                        extra = sorted(previous_sectors - current_sectors)
                        parts = []
                        if missing:
                            parts.append(f"tidak ada di {prev_spec.tahun}: {', '.join(missing)}")
                        if extra:
                            parts.append(f"hanya ada di {prev_spec.tahun}: {', '.join(extra)}")
                        yoy_note = (
                            f"Cakupan sub-sektor berbeda ({'; '.join(parts)}), "
                            "sehingga pertumbuhan tidak sepenuhnya apple-to-apple."
                        )

            insights = self._overview_insights(
                df, prov, kom, total_volume, total_value, spec
            )

            return OverviewResponse(
                filters=filters,
                scope=scope,
                kpis=KPIBlock(
                    total_volume_ton=total_volume,
                    total_nilai_rp=total_value,
                    harga_per_kg=_price(total_volume, total_value),
                    provinsi_count=scope.province_count,
                    kabupaten_count=scope.regency_count,
                    sector_count=scope.sector_count,
                    top_provinsi=top_provinsi_ref,
                    top_komoditas=top_komoditas_ref,
                    volume_yoy_pct=yoy_volume,
                    nilai_yoy_pct=yoy_value,
                    yoy_reference_year=yoy_year,
                    yoy_note=yoy_note,
                ),
                composition=composition,
                top_provinces=[
                    RankedRegion(
                        provinsi=str(row.provinsi),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        rank_volume=_i(row.rank_volume),
                        rank_nilai=_i(row.rank_nilai),
                        kabupaten_count=_i(row.kabupaten_count),
                        top_komoditas=str(row.top_komoditas),
                    )
                    for row in top_prov.itertuples(index=False)
                ],
                top_commodities=[
                    RankedCommodity(
                        komoditas=str(row.komoditas),
                        kelompok_ikan=str(row.kelompok_ikan),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        rank_volume=_i(row.rank_volume),
                        rank_nilai=_i(row.rank_nilai),
                        has_species_detail=bool(row.has_species_detail),
                    )
                    for row in top_kom.itertuples(index=False)
                ],
                map=[
                    MapProvince(
                        provinsi=str(row.provinsi),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        top_komoditas=str(row.top_komoditas),
                    )
                    for row in map_rows.itertuples(index=False)
                ],
                insights=insights,
                coverage_note=self._coverage_note(spec, df),
            )

        return self._cached(("overview", spec), build)

    def _overview_insights(
        self,
        df: pd.DataFrame,
        prov: pd.DataFrame,
        kom: pd.DataFrame,
        total_volume: float,
        total_value: float,
        spec: FilterSpec,
    ) -> list[Insight]:
        insights: list[Insight] = []
        if df.empty:
            return [
                Insight(
                    id="empty",
                    tone="warning",
                    title="Tidak ada data pada kombinasi filter ini",
                    text="Kosongkan sebagian filter atau ganti tahun untuk melihat hasil.",
                )
            ]

        top_prov = prov.sort_values("volume_ton", ascending=False).iloc[0]
        insights.append(
            Insight(
                id="top-province",
                tone="info",
                title=f"Sentra produksi: {_label_province(str(top_prov['provinsi']))}",
                text=(
                    f"Kontribusi {_fmt_pct(float(top_prov['share_volume']))} volume dan "
                    f"{_fmt_pct(float(top_prov['share_nilai']))} nilai ekonomi. "
                    f"Harga rata-rata {_fmt_price(_f(top_prov['harga_per_kg']))}."
                ),
                metric="volume",
            )
        )

        if not prov.empty:
            top5 = prov.nlargest(5, "volume_ton")["share_volume"].sum()
            insights.append(
                Insight(
                    id="concentration",
                    tone="neutral" if top5 < 0.6 else "warning",
                    title="Konsentrasi wilayah",
                    text=(
                        f"Lima provinsi teratas menguasai {_fmt_pct(float(top5))} volume "
                        f"produksi; {len(prov) - 5 if len(prov) > 5 else 0} provinsi lainnya "
                        "berbagi sisanya."
                    ),
                    metric="volume",
                )
            )

        if not kom.empty:
            mass = kom.nlargest(1, "volume_ton").iloc[0]
            value = kom.nlargest(1, "nilai_rp").iloc[0]
            if str(mass["komoditas"]) != str(value["komoditas"]):
                insights.append(
                    Insight(
                        id="mass-vs-value",
                        tone="info",
                        title="Komoditas massal vs bernilai tinggi",
                        text=(
                            f"{str(mass['komoditas']).title()} memimpin volume "
                            f"({_fmt_pct(float(mass['share_volume']))} pangsa) dengan harga "
                            f"{_fmt_price(_f(mass['harga_per_kg']))}; "
                            f"{str(value['komoditas']).title()} memimpin nilai ekonomi "
                            f"({_fmt_pct(float(value['share_nilai']))} pangsa) pada "
                            f"{_fmt_price(_f(value['harga_per_kg']))}."
                        ),
                        metric="both",
                    )
                )

        threshold = self._price_threshold(total_volume)
        eligible = kom[kom["volume_ton"] >= threshold].copy() if not kom.empty else kom
        if not eligible.empty:
            prices = eligible["harga_per_kg"].replace([np.inf, -np.inf], np.nan).dropna()
            if not prices.empty:
                premium = eligible.nlargest(1, "harga_per_kg").iloc[0]
                median = float(prices.median())
                insights.append(
                    Insight(
                        id="price-premium",
                        tone="positive",
                        title="Premium harga per kilogram",
                        text=(
                            f"{str(premium['komoditas']).title()} memiliki harga "
                            f"{_fmt_price(_f(premium['harga_per_kg']))}, "
                            f"{_fmt_number(float(premium['harga_per_kg']) / median, 1)}x median "
                            f"komoditas lain ({_fmt_price(median)}). Ambang volume "
                            f"{_fmt_ton(threshold)}."
                        ),
                        metric="price",
                    )
                )

        return insights

    # ------------------------------------------------------------------
    # Sub-sector
    # ------------------------------------------------------------------
    def sub_sector(self, spec: FilterSpec) -> SubSectorResponse:
        def build() -> SubSectorResponse:
            df = self.filtered(spec)
            total_volume = float(df["volume_ton"].sum()) if not df.empty else 0.0
            total_value = float(df["nilai_rp"].sum()) if not df.empty else 0.0
            scope = self._scope(df, spec)

            by_usaha = self._add_derived(
                self._agg(df, ["jenis_usaha"]).rename(columns={"jenis_usaha": "label"}),
                total_volume,
                total_value,
            ).sort_values("volume_ton", ascending=False)
            by_sub = self._add_derived(
                self._agg(df, ["sub_sector"]).rename(columns={"sub_sector": "label"}),
                total_volume,
                total_value,
            ).sort_values("volume_ton", ascending=False)
            by_matra = self._add_derived(
                self._agg(df, ["matra"]).rename(columns={"matra": "label"}),
                total_volume,
                total_value,
            )
            if not by_matra.empty:
                by_matra["order"] = by_matra["label"].map(
                    {label: index for index, label in enumerate(MATRA_ORDER)}
                ).fillna(99)
                by_matra = by_matra.sort_values(["order", "volume_ton"], ascending=[True, False])

            benchmark_rows: list[BenchmarkRow] = []
            if not df.empty:
                bench = self._agg(df, ["jenis_usaha", "sub_sector"])
                bench = self._add_derived(bench, total_volume, total_value)
                counts = (
                    df.groupby("jenis_usaha", observed=True)
                    .agg(
                        provinsi_count=("provinsi", "nunique"),
                        komoditas_count=("komoditas", "nunique"),
                    )
                    .reset_index()
                )
                bench = bench.merge(counts, on="jenis_usaha", how="left")
                bench = bench.sort_values("volume_ton", ascending=False)
                benchmark_rows = [
                    BenchmarkRow(
                        jenis_usaha=str(row.jenis_usaha),
                        sub_sector=str(row.sub_sector),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        provinsi_count=_i(row.provinsi_count),
                        komoditas_count=_i(row.komoditas_count),
                    )
                    for row in bench.itertuples(index=False)
                ]

            efficiency: list[EfficiencyRow] = []
            eff = self._add_derived(
                self._agg(df, ["jenis_usaha", "sub_sector", "matra"]),
                total_volume,
                total_value,
            )
            eff = eff[eff["volume_ton"] >= self._price_threshold(total_volume)]
            if not eff.empty:
                eff = eff.sort_values("harga_per_kg", ascending=False)
                for row in eff.itertuples(index=False):
                    efficiency.append(
                        EfficiencyRow(
                            key=f"{row.jenis_usaha} · {row.matra}",
                            label=f"{row.jenis_usaha} · {row.matra}",
                            sub_sector=str(row.sub_sector),
                            matra=str(row.matra),
                            volume_ton=_r(row.volume_ton),
                            nilai_rp=_r(row.nilai_rp, 2),
                            harga_per_kg=_f(row.harga_per_kg),
                        )
                    )

            trend_df = self.filtered(spec, ignore_year=True)
            trend: list[TrendRow] = []
            trend_totals: list[TrendTotal] = []
            coverage: list[CoverageYear] = []
            if not trend_df.empty:
                trend_agg = (
                    trend_df.groupby(["tahun", "jenis_usaha"], observed=True)
                    .agg(
                        volume_ton=("volume_ton", "sum"),
                        nilai_rp=("nilai_rp", "sum"),
                    )
                    .reset_index()
                    .sort_values(["tahun", "jenis_usaha"])
                )
                trend = [
                    TrendRow(
                        tahun=int(row.tahun),
                        jenis_usaha=str(row.jenis_usaha),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_price(float(row.volume_ton), float(row.nilai_rp)),
                    )
                    for row in trend_agg.itertuples(index=False)
                ]
                totals = (
                    trend_df.groupby("tahun", observed=True)
                    .agg(
                        volume_ton=("volume_ton", "sum"),
                        nilai_rp=("nilai_rp", "sum"),
                        sector_count=("jenis_usaha", "nunique"),
                    )
                    .reset_index()
                    .sort_values("tahun")
                )
                trend_totals = [
                    TrendTotal(
                        tahun=int(row.tahun),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_price(float(row.volume_ton), float(row.nilai_rp)),
                        sector_count=_i(row.sector_count),
                    )
                    for row in totals.itertuples(index=False)
                ]
                coverage = self._year_coverage(trend_df)

            insights: list[Insight] = []
            if not df.empty:
                usaha = by_usaha.sort_values("volume_ton", ascending=False).iloc[0]
                value_leader = by_usaha.nlargest(1, "nilai_rp").iloc[0]
                insights.append(
                    Insight(
                        id="sector-volume",
                        tone="info",
                        title=f"Sub-sektor dominan: {usaha['label']}",
                        text=(
                            f"{_fmt_pct(float(usaha['share_volume']))} volume dan "
                            f"{_fmt_pct(float(usaha['share_nilai']))} nilai ekonomi. "
                            f"Harga rata-rata {_fmt_price(_f(usaha['harga_per_kg']))}."
                        ),
                        metric="volume",
                    )
                )
                if str(usaha["label"]) != str(value_leader["label"]):
                    insights.append(
                        Insight(
                            id="sector-value",
                            tone="positive",
                            title=f"Pemimpin nilai: {value_leader['label']}",
                            text=(
                                f"Kontribusi nilai {_fmt_pct(float(value_leader['share_nilai']))} "
                                f"dengan harga {_fmt_price(_f(value_leader['harga_per_kg']))}, "
                                f"lebih tinggi dari pemimpin volume."
                            ),
                            metric="nilai",
                        )
                    )
                if not by_matra.empty:
                    matra = by_matra.sort_values("volume_ton", ascending=False).iloc[0]
                    insights.append(
                        Insight(
                            id="matra",
                            tone="neutral",
                            title=f"Matra terbesar: {matra['label']}",
                            text=(
                                f"Menyumbang {_fmt_pct(float(matra['share_volume']))} volume "
                                f"dan {_fmt_pct(float(matra['share_nilai']))} nilai. "
                                f"Harga {_fmt_price(_f(matra['harga_per_kg']))}."
                            ),
                            metric="both",
                        )
                    )

            return SubSectorResponse(
                filters=spec.echo(self.years),
                scope=scope,
                by_jenis_usaha=self._metric_breakdown(by_usaha, "label"),
                by_sub_sector=self._metric_breakdown(by_sub, "label"),
                by_matra=self._metric_breakdown(by_matra, "label"),
                benchmark=benchmark_rows,
                efficiency=efficiency,
                trend=trend,
                trend_totals=trend_totals,
                coverage=coverage,
                insights=insights,
                trend_note=(
                    "Tren historis mengabaikan filter tahun, tetapi tetap mengikuti filter "
                    "wilayah, jenis usaha, matra, dan komoditas. Tahun dengan cakupan "
                    "sub-sektor tidak lengkap ditandai pada grafik."
                ),
            )

        return self._cached(("sub_sector", spec), build)

    # ------------------------------------------------------------------
    # Commodities
    # ------------------------------------------------------------------
    def commodities(self, spec: FilterSpec) -> CommoditiesResponse:
        def build() -> CommoditiesResponse:
            df = self.filtered(spec)
            total_volume = float(df["volume_ton"].sum()) if not df.empty else 0.0
            total_value = float(df["nilai_rp"].sum()) if not df.empty else 0.0
            scope = self._scope(df, spec)

            kom = self._add_derived(
                self._agg(df, ["komoditas", "kelompok_ikan"]), total_volume, total_value
            )
            if not kom.empty:
                kom["rank_volume"] = self._rank(kom["volume_ton"])
                kom["rank_nilai"] = self._rank(kom["nilai_rp"])
                detail_commodities = set(
                    df.loc[
                        df["jenis_ikan"].astype(str).str.len() > 0, "komoditas"
                    ].unique()
                )
                kom["has_species_detail"] = kom["komoditas"].isin(detail_commodities)
                kom = kom.sort_values("volume_ton", ascending=False).reset_index(drop=True)

            def ranked(frame: pd.DataFrame) -> list[RankedCommodity]:
                return [
                    RankedCommodity(
                        komoditas=str(row.komoditas),
                        kelompok_ikan=str(row.kelompok_ikan),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        rank_volume=_i(row.rank_volume),
                        rank_nilai=_i(row.rank_nilai),
                        has_species_detail=bool(row.has_species_detail),
                    )
                    for row in frame.itertuples(index=False)
                ]

            top_volume = ranked(kom.nlargest(15, "volume_ton")) if not kom.empty else []
            top_nilai = ranked(kom.nlargest(15, "nilai_rp")) if not kom.empty else []

            threshold = self._price_threshold(total_volume)
            eligible = kom[kom["volume_ton"] >= threshold].copy() if not kom.empty else kom
            eligible = eligible.replace([np.inf, -np.inf], np.nan).dropna(subset=["harga_per_kg"])
            eligible = eligible.sort_values("harga_per_kg", ascending=False)
            price_efficiency = [
                PriceEfficiencyRow(
                    komoditas=str(row.komoditas),
                    kelompok_ikan=str(row.kelompok_ikan),
                    volume_ton=_r(row.volume_ton),
                    nilai_rp=_r(row.nilai_rp, 2),
                    harga_per_kg=_f(row.harga_per_kg),
                    share_volume=_r(row.share_volume, 6),
                    share_nilai=_r(row.share_nilai, 6),
                    rank=index + 1,
                )
                for index, row in enumerate(eligible.head(25).itertuples(index=False))
            ]

            price_stats = self._price_stats(eligible["harga_per_kg"], threshold)

            rank_gaps: list[RankGapRow] = []
            if not kom.empty:
                candidates = kom[
                    (kom["rank_volume"] <= 30) | (kom["rank_nilai"] <= 30)
                ].copy()
                candidates["gap"] = candidates["rank_nilai"] - candidates["rank_volume"]
                candidates["abs_gap"] = candidates["gap"].abs()
                candidates = candidates[candidates["abs_gap"] >= 3]
                candidates = candidates.sort_values("abs_gap", ascending=False).head(12)
                for row in candidates.itertuples(index=False):
                    rank_gaps.append(
                        RankGapRow(
                            komoditas=str(row.komoditas),
                            kelompok_ikan=str(row.kelompok_ikan),
                            volume_ton=_r(row.volume_ton),
                            nilai_rp=_r(row.nilai_rp, 2),
                            harga_per_kg=_f(row.harga_per_kg),
                            rank_volume=_i(row.rank_volume),
                            rank_nilai=_i(row.rank_nilai),
                            gap=_i(row.gap),
                            direction="volume_heavy" if row.gap > 0 else "value_heavy",
                        )
                    )

            treemap = self._treemap(df, total_volume, total_value)
            insights = self._commodity_insights(df, kom, price_stats, threshold)

            return CommoditiesResponse(
                filters=spec.echo(self.years),
                scope=scope,
                treemap=treemap,
                top_volume=top_volume,
                top_nilai=top_nilai,
                price_efficiency=price_efficiency,
                price_stats=price_stats,
                rank_gaps=rank_gaps,
                insights=insights,
                note=(
                    "Treemap menampilkan kelompok/komoditas teratas menurut volume dan nilai. "
                    "Cabang 'Lainnya' adalah agregasi data aktual yang tidak masuk daftar "
                    "teratas, bukan angka dummy."
                ),
            )

        return self._cached(("commodities", spec), build)

    def _treemap(
        self, df: pd.DataFrame, total_volume: float, total_value: float
    ) -> list[TreemapNode]:
        if df.empty:
            return []

        group = (
            df.groupby("kelompok_ikan", observed=True)
            .agg(volume_ton=("volume_ton", "sum"), nilai_rp=("nilai_rp", "sum"))
            .reset_index()
        )
        if group.empty:
            return []

        selected_groups = set(
            group.nlargest(15, "volume_ton")["kelompok_ikan"].tolist()
            + group.nlargest(15, "nilai_rp")["kelompok_ikan"].tolist()
        )

        leaf = (
            df.groupby(["kelompok_ikan", "komoditas"], observed=True)
            .agg(volume_ton=("volume_ton", "sum"), nilai_rp=("nilai_rp", "sum"))
            .reset_index()
        )
        detail_by_group: dict[str, bool] = {}
        for group_name, subset in leaf.groupby("kelompok_ikan", observed=True):
            detail_by_group[str(group_name)] = bool(
                (subset["komoditas"].astype(str) != str(group_name)).any()
            )

        nodes: list[TreemapNode] = []
        omitted_groups = group[~group["kelompok_ikan"].isin(selected_groups)]

        for row in group[group["kelompok_ikan"].isin(selected_groups)].itertuples(index=False):
            group_name = str(row.kelompok_ikan)
            group_volume = float(row.volume_ton)
            group_value = float(row.nilai_rp)
            group_price = _price(group_volume, group_value)
            nodes.append(
                TreemapNode(
                    id=f"g:{group_name}",
                    label=group_name,
                    parent="",
                    level=1,
                    kelompok_ikan=group_name,
                    volume_ton=_r(group_volume),
                    nilai_rp=_r(group_value, 2),
                    harga_per_kg=group_price,
                    share_volume=_r(_share(group_volume, total_volume), 6),
                    share_nilai=_r(_share(group_value, total_value), 6),
                )
            )
            if not detail_by_group.get(group_name, False):
                continue

            leaves = leaf[leaf["kelompok_ikan"] == group_name].copy()
            if leaves.empty:
                continue
            chosen = set(
                leaves.nlargest(8, "volume_ton")["komoditas"].tolist()
                + leaves.nlargest(8, "nilai_rp")["komoditas"].tolist()
            )
            chosen_rows = leaves[leaves["komoditas"].isin(chosen)].sort_values(
                "volume_ton", ascending=False
            )
            for child in chosen_rows.itertuples(index=False):
                commodity = str(child.komoditas)
                volume = float(child.volume_ton)
                value = float(child.nilai_rp)
                nodes.append(
                    TreemapNode(
                        id=f"c:{group_name}|{commodity}",
                        label=commodity,
                        parent=f"g:{group_name}",
                        level=2,
                        kelompok_ikan=group_name,
                        volume_ton=_r(volume),
                        nilai_rp=_r(value, 2),
                        harga_per_kg=_price(volume, value),
                        share_volume=_r(_share(volume, total_volume), 6),
                        share_nilai=_r(_share(value, total_value), 6),
                    )
                )
            remainder = leaves[~leaves["komoditas"].isin(chosen)]
            if not remainder.empty:
                volume = float(remainder["volume_ton"].sum())
                value = float(remainder["nilai_rp"].sum())
                nodes.append(
                    TreemapNode(
                        id=f"c:{group_name}|__lainnya__",
                        label="Lainnya dalam kelompok",
                        parent=f"g:{group_name}",
                        level=2,
                        kelompok_ikan=group_name,
                        volume_ton=_r(volume),
                        nilai_rp=_r(value, 2),
                        harga_per_kg=_price(volume, value),
                        share_volume=_r(_share(volume, total_volume), 6),
                        share_nilai=_r(_share(value, total_value), 6),
                        aggregated=True,
                    )
                )

        if not omitted_groups.empty:
            volume = float(omitted_groups["volume_ton"].sum())
            value = float(omitted_groups["nilai_rp"].sum())
            if volume > 0 or value > 0:
                nodes.append(
                    TreemapNode(
                        id="g:__kelompok_lainnya__",
                        label="Kelompok lainnya",
                        parent="",
                        level=1,
                        kelompok_ikan="",
                        volume_ton=_r(volume),
                        nilai_rp=_r(value, 2),
                        harga_per_kg=_price(volume, value),
                        share_volume=_r(_share(volume, total_volume), 6),
                        share_nilai=_r(_share(value, total_value), 6),
                        aggregated=True,
                    )
                )
        return nodes

    def _commodity_insights(
        self,
        df: pd.DataFrame,
        kom: pd.DataFrame,
        price_stats: PriceStats,
        threshold: float,
    ) -> list[Insight]:
        if df.empty or kom.empty:
            return [
                Insight(
                    id="empty",
                    tone="warning",
                    title="Tidak ada komoditas pada filter ini",
                    text="Coba longgarkan filter wilayah atau komoditas.",
                )
            ]
        insights: list[Insight] = []
        mass = kom.nlargest(1, "volume_ton").iloc[0]
        value = kom.nlargest(1, "nilai_rp").iloc[0]
        insights.append(
            Insight(
                id="mass",
                tone="info",
                title=f"Volume terbesar: {str(mass['komoditas']).title()}",
                text=(
                    f"{_fmt_ton(float(mass['volume_ton']))} atau "
                    f"{_fmt_pct(float(mass['share_volume']))} volume nasional, "
                    f"dengan harga {_fmt_price(_f(mass['harga_per_kg']))}."
                ),
                metric="volume",
            )
        )
        insights.append(
            Insight(
                id="value",
                tone="positive",
                title=f"Nilai tertinggi: {str(value['komoditas']).title()}",
                text=(
                    f"{_fmt_rupiah(float(value['nilai_rp']))} atau "
                    f"{_fmt_pct(float(value['share_nilai']))} nilai ekonomi, "
                    f"dengan harga {_fmt_price(_f(value['harga_per_kg']))}."
                ),
                metric="nilai",
            )
        )
        if price_stats.median is not None:
            insights.append(
                Insight(
                    id="price-median",
                    tone="neutral",
                    title="Sebaran harga per kilogram",
                    text=(
                        f"Median {_fmt_price(price_stats.median)}; rentang antarkuartil "
                        f"{_fmt_price(price_stats.p25)}–{_fmt_price(price_stats.p75)}. "
                        f"Hanya unit dengan volume ≥ {_fmt_ton(threshold)} yang dihitung."
                    ),
                    metric="price",
                )
            )
        if not kom.empty:
            premium = kom[kom["volume_ton"] >= threshold].nlargest(1, "harga_per_kg")
            if not premium.empty:
                row = premium.iloc[0]
                insights.append(
                    Insight(
                        id="premium",
                        tone="positive",
                        title=f"Harga premium: {str(row['komoditas']).title()}",
                        text=(
                            f"{_fmt_price(_f(row['harga_per_kg']))} per kg pada volume "
                            f"{_fmt_ton(float(row['volume_ton']))}."
                        ),
                        metric="price",
                    )
                )
        return insights

    # ------------------------------------------------------------------
    # Regional
    # ------------------------------------------------------------------
    def regional(self, spec: FilterSpec) -> RegionalResponse:
        def build() -> RegionalResponse:
            df = self.filtered(spec)
            total_volume = float(df["volume_ton"].sum()) if not df.empty else 0.0
            total_value = float(df["nilai_rp"].sum()) if not df.empty else 0.0
            scope = self._scope(df, spec)

            prov = self._agg(df, ["provinsi"])
            if not prov.empty:
                counts = (
                    df.loc[df["kabupaten_kota"] != ""]
                    .groupby("provinsi", observed=True)["kabupaten_kota"]
                    .nunique()
                    .rename("kabupaten_count")
                    .reset_index()
                )
                prov = prov.merge(counts, on="provinsi", how="left")
                prov["top_komoditas"] = prov["provinsi"].map(
                    self._top_map(df, "provinsi", "volume_ton")
                ).fillna("")
                prov = self._add_derived(prov, total_volume, total_value)
                prov["rank_volume"] = self._rank(prov["volume_ton"])
                prov["rank_nilai"] = self._rank(prov["nilai_rp"])
                prov["kabupaten_count"] = prov["kabupaten_count"].fillna(0).astype(int)
                prov = prov.sort_values("volume_ton", ascending=False).reset_index(drop=True)

            kab = self._agg(df[df["kabupaten_kota"] != ""], ["provinsi", "kabupaten_kota"])
            if not kab.empty:
                kab["top_komoditas"] = kab.apply(
                    lambda row: self._top_kab_commodity(
                        df, row["provinsi"], row["kabupaten_kota"]
                    ),
                    axis=1,
                )
                kab = self._add_derived(kab, total_volume, total_value)
                kab["rank_volume"] = self._rank(kab["volume_ton"])
                kab["rank_nilai"] = self._rank(kab["nilai_rp"])
                kab = kab.sort_values("volume_ton", ascending=False).reset_index(drop=True)

            disparity = DisparityBlock(
                volume=self._disparity(prov, "volume_ton"),
                nilai=self._disparity(prov, "nilai_rp"),
            )

            selected: SelectedProvince | None = None
            if len(spec.provinsi) == 1 and not df.empty:
                province = spec.provinsi[0]
                province_df = df[df["provinsi"] == province]
                commodities = self._agg(province_df, ["komoditas", "kelompok_ikan"])
                if not commodities.empty:
                    pv = float(province_df["volume_ton"].sum())
                    pval = float(province_df["nilai_rp"].sum())
                    commodities = self._add_derived(commodities, pv, pval)
                    commodities["rank_volume"] = self._rank(commodities["volume_ton"])
                    commodities["rank_nilai"] = self._rank(commodities["nilai_rp"])
                    commodities = commodities.nlargest(10, "volume_ton")
                province_kab = kab[kab["provinsi"] == province] if not kab.empty else kab
                selected = SelectedProvince(
                    provinsi=province,
                    kabupaten_count=int(
                        province_df.loc[
                            province_df["kabupaten_kota"] != "", "kabupaten_kota"
                        ].nunique()
                    ),
                    top_komoditas=str(province_df.groupby("komoditas", observed=True)["volume_ton"].sum().idxmax())
                    if not province_df.empty
                    else "",
                    top_kelompok=str(province_df.groupby("kelompok_ikan", observed=True)["volume_ton"].sum().idxmax())
                    if not province_df.empty
                    else "",
                    commodities=[
                        RankedCommodity(
                            komoditas=str(row.komoditas),
                            kelompok_ikan=str(row.kelompok_ikan),
                            volume_ton=_r(row.volume_ton),
                            nilai_rp=_r(row.nilai_rp, 2),
                            harga_per_kg=_f(row.harga_per_kg),
                            share_volume=_r(row.share_volume, 6),
                            share_nilai=_r(row.share_nilai, 6),
                            rank_volume=_i(row.rank_volume),
                            rank_nilai=_i(row.rank_nilai),
                            has_species_detail=bool(
                                province_df.loc[
                                    province_df["komoditas"] == row.komoditas,
                                    "jenis_ikan",
                                ].astype(str).str.len().gt(0).any()
                            ),
                        )
                        for row in commodities.itertuples(index=False)
                    ],
                    regencies=[
                        RankedRegency(
                            provinsi=str(row.provinsi),
                            kabupaten_kota=str(row.kabupaten_kota),
                            volume_ton=_r(row.volume_ton),
                            nilai_rp=_r(row.nilai_rp, 2),
                            harga_per_kg=_f(row.harga_per_kg),
                            share_volume=_r(row.share_volume, 6),
                            share_nilai=_r(row.share_nilai, 6),
                            rank_volume=_i(row.rank_volume),
                            rank_nilai=_i(row.rank_nilai),
                            top_komoditas=str(row.top_komoditas),
                        )
                        for row in province_kab.head(25).itertuples(index=False)
                    ],
                )

            insights: list[Insight] = []
            if not prov.empty:
                top = prov.iloc[0]
                insights.append(
                    Insight(
                        id="top-province",
                        tone="info",
                        title=f"Provinsi teratas: {_label_province(str(top['provinsi']))}",
                        text=(
                            f"{_fmt_ton(float(top['volume_ton']))} "
                            f"({_fmt_pct(float(top['share_volume']))} pangsa volume) dan "
                            f"{_fmt_rupiah(float(top['nilai_rp']))} nilai ekonomi."
                        ),
                        metric="both",
                    )
                )
                top5v = float(prov.nlargest(5, "volume_ton")["share_volume"].sum())
                top5n = float(prov.nlargest(5, "nilai_rp")["share_nilai"].sum())
                insights.append(
                    Insight(
                        id="concentration",
                        tone="warning" if top5v >= 0.6 else "neutral",
                        title="Ketimpangan wilayah",
                        text=(
                            f"5 provinsi teratas menguasai {_fmt_pct(top5v)} volume dan "
                            f"{_fmt_pct(top5n)} nilai. Gini volume "
                            f"{_fmt_number(disparity.volume.gini, 3)}; "
                            f"HHI {_fmt_number(disparity.volume.hhi, 3)}."
                        ),
                        metric="volume",
                    )
                )
            if not kab.empty:
                top_kab = kab.iloc[0]
                insights.append(
                    Insight(
                        id="top-regency",
                        tone="positive",
                        title=f"Kab/Kota teratas: {str(top_kab['kabupaten_kota']).title()}",
                        text=(
                            f"Di {_label_province(str(top_kab['provinsi']))}, dengan "
                            f"{_fmt_ton(float(top_kab['volume_ton']))} volume; komoditas "
                            f"unggulan {str(top_kab['top_komoditas']).title()}."
                        ),
                        metric="volume",
                    )
                )

            return RegionalResponse(
                filters=spec.echo(self.years),
                scope=scope,
                provinces=[
                    RankedRegion(
                        provinsi=str(row.provinsi),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        rank_volume=_i(row.rank_volume),
                        rank_nilai=_i(row.rank_nilai),
                        kabupaten_count=_i(row.kabupaten_count),
                        top_komoditas=str(row.top_komoditas),
                    )
                    for row in prov.itertuples(index=False)
                ],
                kabupaten=[
                    RankedRegency(
                        provinsi=str(row.provinsi),
                        kabupaten_kota=str(row.kabupaten_kota),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        rank_volume=_i(row.rank_volume),
                        rank_nilai=_i(row.rank_nilai),
                        top_komoditas=str(row.top_komoditas),
                    )
                    for row in kab.itertuples(index=False)
                ],
                map=[
                    MapProvince(
                        provinsi=str(row.provinsi),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        share_volume=_r(row.share_volume, 6),
                        share_nilai=_r(row.share_nilai, 6),
                        top_komoditas=str(row.top_komoditas),
                    )
                    for row in prov.itertuples(index=False)
                ],
                disparity=disparity,
                selected_province=selected,
                insights=insights,
            )

        return self._cached(("regional", spec), build)

    @staticmethod
    def _top_kab_commodity(df: pd.DataFrame, province: str, regency: str) -> str:
        subset = df[(df["provinsi"] == province) & (df["kabupaten_kota"] == regency)]
        if subset.empty:
            return ""
        grouped = subset.groupby("komoditas", observed=True)["volume_ton"].sum()
        return str(grouped.idxmax()) if not grouped.empty else ""

    @staticmethod
    def _disparity(df: pd.DataFrame, metric: str) -> DisparityMetric:
        if df.empty:
            return DisparityMetric(
                gini=0.0, hhi=0.0, top5_share=0.0, top10_share=0.0, count=0, lorenz=[]
            )
        values = df[metric].astype(float).clip(lower=0).sort_values().to_numpy()
        total = float(values.sum())
        count = int(len(values))
        if total <= 0:
            return DisparityMetric(
                gini=0.0, hhi=0.0, top5_share=0.0, top10_share=0.0, count=count, lorenz=[]
            )
        shares = values / total
        gini = float(
            (2 * np.sum(np.arange(1, count + 1) * values) / (count * total))
            - (count + 1) / count
        )
        hhi = float(np.sum(shares**2))
        sorted_desc = np.sort(shares)[::-1]
        lorenz: list[LorenzPoint] = []
        cumulative = 0.0
        for index, share in enumerate(shares, start=1):
            cumulative += float(share)
            lorenz.append(
                LorenzPoint(
                    rank=index,
                    share=_r(share, 6),
                    cumulative_share=_r(cumulative, 6),
                )
            )
        return DisparityMetric(
            gini=_r(max(0.0, min(1.0, gini)), 4),
            hhi=_r(hhi, 4),
            top5_share=_r(float(sorted_desc[:5].sum()), 6),
            top10_share=_r(float(sorted_desc[:10].sum()), 6),
            count=count,
            lorenz=lorenz,
        )

    # ------------------------------------------------------------------
    # Deep dive
    # ------------------------------------------------------------------
    def deep_dive(self, spec: FilterSpec, group_by: str = "komoditas") -> DeepDiveResponse:
        group_by = "provinsi" if group_by == "provinsi" else "komoditas"

        def build() -> DeepDiveResponse:
            df = self.filtered(spec)
            total_volume = float(df["volume_ton"].sum()) if not df.empty else 0.0
            total_value = float(df["nilai_rp"].sum()) if not df.empty else 0.0
            scope = self._scope(df, spec)

            scatter: list[ScatterPoint] = []
            medians: dict[str, float] = {}
            quadrants: list[QuadrantSummary] = []
            note = ""

            if not df.empty and group_by == "komoditas":
                agg = self._add_derived(
                    self._agg(df, ["komoditas", "kelompok_ikan"]),
                    total_volume,
                    total_value,
                )
                selected = pd.concat(
                    [agg.nlargest(120, "volume_ton"), agg.nlargest(120, "nilai_rp")]
                ).drop_duplicates(subset=["komoditas", "kelompok_ikan"])
                note = (
                    "Scatter menampilkan gabungan 120 komoditas teratas menurut volume dan "
                    "120 teratas menurut nilai; total pangsa tetap dihitung dari seluruh data."
                )
            elif not df.empty:
                agg = self._add_derived(
                    self._agg(df, ["provinsi"]), total_volume, total_value
                )
                dominant = (
                    df.groupby(["provinsi", "sub_sector"], observed=True)["volume_ton"]
                    .sum()
                    .reset_index()
                )
                idx = dominant.groupby("provinsi", observed=True)["volume_ton"].idxmax()
                dominant_map = {
                    str(row.provinsi): str(row.sub_sector)
                    for _, row in dominant.loc[idx].iterrows()
                }
                agg["dimension"] = agg["provinsi"].map(dominant_map).fillna("")
                selected = agg
                note = (
                    "Scatter menampilkan seluruh provinsi. Warna menunjukkan sub-sektor "
                    "dominan (volume terbesar) di provinsi tersebut."
                )
            else:
                selected = pd.DataFrame()

            if not selected.empty:
                median_volume = float(selected["volume_ton"].median())
                median_value = float(selected["nilai_rp"].median())
                medians = {
                    "volume_ton": _r(median_volume),
                    "nilai_rp": _r(median_value, 2),
                }
                quadrant_labels = {
                    "high_volume_high_value": "High Volume – High Value",
                    "low_volume_high_value": "Low Volume – High Value",
                    "high_volume_low_value": "High Volume – Low Value",
                    "low_volume_low_value": "Low Volume – Low Value",
                }
                quad_bucket: dict[str, dict[str, float]] = {
                    key: {"count": 0, "volume_ton": 0.0, "nilai_rp": 0.0}
                    for key in quadrant_labels
                }
                if group_by == "komoditas":
                    for row in selected.itertuples(index=False):
                        high_volume = float(row.volume_ton) >= median_volume
                        high_value = float(row.nilai_rp) >= median_value
                        if high_volume and high_value:
                            quadrant = "high_volume_high_value"
                        elif not high_volume and high_value:
                            quadrant = "low_volume_high_value"
                        elif high_volume and not high_value:
                            quadrant = "high_volume_low_value"
                        else:
                            quadrant = "low_volume_low_value"
                        bucket = quad_bucket[quadrant]
                        bucket["count"] += 1
                        bucket["volume_ton"] += float(row.volume_ton)
                        bucket["nilai_rp"] += float(row.nilai_rp)
                        scatter.append(
                            ScatterPoint(
                                key=str(row.komoditas),
                                label=str(row.komoditas),
                                volume_ton=_r(row.volume_ton),
                                nilai_rp=_r(row.nilai_rp, 2),
                                harga_per_kg=_f(row.harga_per_kg),
                                share_volume=_r(row.share_volume, 6),
                                share_nilai=_r(row.share_nilai, 6),
                                dimension=str(row.kelompok_ikan),
                                quadrant=quadrant,
                                kelompok_ikan=str(row.kelompok_ikan),
                            )
                        )
                else:
                    for row in selected.itertuples(index=False):
                        high_volume = float(row.volume_ton) >= median_volume
                        high_value = float(row.nilai_rp) >= median_value
                        if high_volume and high_value:
                            quadrant = "high_volume_high_value"
                        elif not high_volume and high_value:
                            quadrant = "low_volume_high_value"
                        elif high_volume and not high_value:
                            quadrant = "high_volume_low_value"
                        else:
                            quadrant = "low_volume_low_value"
                        bucket = quad_bucket[quadrant]
                        bucket["count"] += 1
                        bucket["volume_ton"] += float(row.volume_ton)
                        bucket["nilai_rp"] += float(row.nilai_rp)
                        scatter.append(
                            ScatterPoint(
                                key=str(row.provinsi),
                                label=_label_province(str(row.provinsi)),
                                volume_ton=_r(row.volume_ton),
                                nilai_rp=_r(row.nilai_rp, 2),
                                harga_per_kg=_f(row.harga_per_kg),
                                share_volume=_r(row.share_volume, 6),
                                share_nilai=_r(row.share_nilai, 6),
                                dimension=str(row.dimension),
                                quadrant=quadrant,
                                provinsi=str(row.provinsi),
                            )
                        )
                quadrants = [
                    QuadrantSummary(
                        quadrant=key,
                        label=label,
                        count=int(quad_bucket[key]["count"]),
                        volume_ton=_r(quad_bucket[key]["volume_ton"]),
                        nilai_rp=_r(quad_bucket[key]["nilai_rp"], 2),
                        share_volume=_r(
                            _share(quad_bucket[key]["volume_ton"], total_volume), 6
                        ),
                        share_nilai=_r(
                            _share(quad_bucket[key]["nilai_rp"], total_value), 6
                        ),
                    )
                    for key, label in quadrant_labels.items()
                ]

            heatmap = self._heatmap(df, total_volume, total_value)

            threshold = self._price_threshold(total_volume)
            outlier_rows: list[OutlierRow] = []
            price_stats = PriceStats(
                median=None,
                p25=None,
                p75=None,
                p90=None,
                min_volume_ton=round(threshold, 4),
                method="Harga per kg pada unit dengan volume di atas ambang minimum.",
            )
            outliers_frame = pd.DataFrame()
            if not df.empty and group_by == "komoditas":
                outliers_frame = self._add_derived(
                    self._agg(df, ["komoditas", "kelompok_ikan"]),
                    total_volume,
                    total_value,
                )
            elif not df.empty:
                outliers_frame = self._add_derived(
                    self._agg(df, ["provinsi"]), total_volume, total_value
                )
            if not outliers_frame.empty:
                outliers_frame = outliers_frame[
                    outliers_frame["volume_ton"] >= threshold
                ].replace([np.inf, -np.inf], np.nan).dropna(subset=["harga_per_kg"])
                price_stats = self._price_stats(outliers_frame["harga_per_kg"], threshold)
                if len(outliers_frame) >= 4:
                    q1 = float(outliers_frame["harga_per_kg"].quantile(0.25))
                    q3 = float(outliers_frame["harga_per_kg"].quantile(0.75))
                    iqr = q3 - q1
                    upper = q3 + 1.5 * iqr
                    lower = max(0.0, q1 - 1.5 * iqr)
                    marked = outliers_frame[
                        (outliers_frame["harga_per_kg"] > upper)
                        | (outliers_frame["harga_per_kg"] < lower)
                    ].sort_values("harga_per_kg", ascending=False)
                    for row in marked.head(12).itertuples(index=False):
                        key = str(row.komoditas) if group_by == "komoditas" else str(row.provinsi)
                        outlier_rows.append(
                            OutlierRow(
                                key=key,
                                label=key,
                                volume_ton=_r(row.volume_ton),
                                nilai_rp=_r(row.nilai_rp, 2),
                                harga_per_kg=_f(row.harga_per_kg) or 0.0,
                                reason=(
                                    "Harga per kg di atas Q3 + 1,5 IQR"
                                    if row.harga_per_kg > upper
                                    else "Harga per kg di bawah Q1 - 1,5 IQR"
                                ),
                            )
                        )

            insights: list[Insight] = []
            if not df.empty and quadrants:
                star = next(
                    (q for q in quadrants if q.quadrant == "high_volume_high_value"), None
                )
                mass = next(
                    (q for q in quadrants if q.quadrant == "high_volume_low_value"), None
                )
                if star:
                    insights.append(
                        Insight(
                            id="quadrant-star",
                            tone="positive",
                            title="Kuadran bintang",
                            text=(
                                f"{star.count} unit berada di High Volume–High Value, "
                                f"menyumbang {_fmt_pct(star.share_volume)} volume dan "
                                f"{_fmt_pct(star.share_nilai)} nilai."
                            ),
                            metric="both",
                        )
                    )
                if mass and mass.count:
                    insights.append(
                        Insight(
                            id="quadrant-mass",
                            tone="warning",
                            title="Volume tinggi, nilai rendah",
                            text=(
                                f"{mass.count} unit berada di kuadran ini dengan "
                                f"{_fmt_pct(mass.share_volume)} volume tetapi hanya "
                                f"{_fmt_pct(mass.share_nilai)} nilai ekonomi."
                            ),
                            metric="both",
                        )
                    )
                if price_stats.median is not None:
                    insights.append(
                        Insight(
                            id="price-median",
                            tone="neutral",
                            title="Median harga per kilogram",
                            text=(
                                f"{_fmt_price(price_stats.median)} pada unit dengan volume "
                                f"≥ {_fmt_ton(threshold)}. Garis kuadran memakai median "
                                "volume dan median nilai."
                            ),
                            metric="price",
                        )
                    )

            return DeepDiveResponse(
                filters=spec.echo(self.years),
                scope=scope,
                group_by=group_by,
                scatter=scatter,
                medians=medians,
                quadrants=quadrants,
                heatmap=heatmap,
                outliers=outlier_rows,
                price_stats=price_stats,
                insights=insights,
                note=note,
            )

        return self._cached(("deep_dive", spec, group_by), build)

    def _heatmap(
        self, df: pd.DataFrame, total_volume: float, total_value: float
    ) -> HeatmapBlock:
        if df.empty:
            return HeatmapBlock()
        prov = (
            df.groupby("provinsi", observed=True)
            .agg(volume_ton=("volume_ton", "sum"), nilai_rp=("nilai_rp", "sum"))
            .reset_index()
        )
        groups = (
            df.groupby("kelompok_ikan", observed=True)
            .agg(volume_ton=("volume_ton", "sum"), nilai_rp=("nilai_rp", "sum"))
            .reset_index()
        )
        provinces = list(
            dict.fromkeys(
                prov.nlargest(15, "volume_ton")["provinsi"].tolist()
                + prov.nlargest(15, "nilai_rp")["provinsi"].tolist()
            )
        )
        group_names = list(
            dict.fromkeys(
                groups.nlargest(15, "volume_ton")["kelompok_ikan"].tolist()
                + groups.nlargest(15, "nilai_rp")["kelompok_ikan"].tolist()
            )
        )
        subset = df[
            df["provinsi"].isin(provinces) & df["kelompok_ikan"].isin(group_names)
        ]
        pivot_volume = (
            subset.pivot_table(
                index="provinsi",
                columns="kelompok_ikan",
                values="volume_ton",
                aggfunc="sum",
                fill_value=0.0,
            )
            .reindex(index=provinces, columns=group_names, fill_value=0.0)
        )
        pivot_value = (
            subset.pivot_table(
                index="provinsi",
                columns="kelompok_ikan",
                values="nilai_rp",
                aggfunc="sum",
                fill_value=0.0,
            )
            .reindex(index=provinces, columns=group_names, fill_value=0.0)
        )
        row_volume = pivot_volume.sum(axis=1).replace(0, np.nan)
        row_value = pivot_value.sum(axis=1).replace(0, np.nan)
        cells: list[HeatmapCell] = []
        for province in provinces:
            for group in group_names:
                volume = float(pivot_volume.loc[province, group])
                value = float(pivot_value.loc[province, group])
                if volume <= 0 and value <= 0:
                    continue
                cells.append(
                    HeatmapCell(
                        provinsi=str(province),
                        kelompok_ikan=str(group),
                        volume_ton=_r(volume),
                        nilai_rp=_r(value, 2),
                        harga_per_kg=_price(volume, value),
                        share_row_volume=_r(
                            float(volume / row_volume.loc[province])
                            if pd.notna(row_volume.loc[province])
                            else 0.0,
                            6,
                        ),
                        share_row_nilai=_r(
                            float(value / row_value.loc[province])
                            if pd.notna(row_value.loc[province])
                            else 0.0,
                            6,
                        ),
                    )
                )
        return HeatmapBlock(
            provinces=[str(province) for province in provinces],
            groups=[str(group) for group in group_names],
            volume=[
                [_r(pivot_volume.loc[province, group]) for group in group_names]
                for province in provinces
            ],
            nilai=[
                [_r(pivot_value.loc[province, group], 2) for group in group_names]
                for province in provinces
            ],
            cells=cells,
        )

    # ------------------------------------------------------------------
    # Explorer
    # ------------------------------------------------------------------
    def explorer(
        self,
        spec: FilterSpec,
        *,
        page: int = 1,
        page_size: int = 50,
        search: str = "",
        sorting: str = "",
    ) -> ExplorerResponse:
        page = max(1, int(page))
        page_size = max(1, min(int(page_size), MAX_PAGE_SIZE))
        sort_columns = self._parse_sorting(sorting)
        key = ("explorer", spec, page, page_size, search.strip(), tuple(sort_columns))

        def build() -> ExplorerResponse:
            df = self.filtered(spec)
            if search.strip():
                needle = search.strip()
                mask = pd.Series(False, index=df.index)
                for column in SEARCHABLE:
                    mask = mask | df[column].astype(str).str.contains(
                        needle, case=False, regex=False, na=False
                    )
                df = df[mask]
            if sort_columns:
                df = df.sort_values(
                    [column for column, _ in sort_columns],
                    ascending=[direction == "asc" for _, direction in sort_columns],
                    kind="stable",
                )
            else:
                df = df.sort_values(
                    ["tahun", "provinsi", "kabupaten_kota", "komoditas"],
                    ascending=[False, True, True, True],
                    kind="stable",
                )
            total = int(len(df))
            total_pages = max(1, math.ceil(total / page_size)) if total else 0
            start = (page - 1) * page_size
            page_df = df.iloc[start : start + page_size]
            rows = []
            for row in page_df.itertuples(index=False):
                rows.append(
                    ExplorerRow(
                        tahun=int(row.tahun),
                        provinsi=str(row.provinsi),
                        kabupaten_kota=str(row.kabupaten_kota),
                        jenis_usaha=str(row.jenis_usaha),
                        sub_sector=str(row.sub_sector),
                        matra=str(row.matra),
                        wpp=str(row.wpp),
                        jenis_pembesaran=str(row.jenis_pembesaran),
                        jenis_perairan=str(row.jenis_perairan),
                        kelompok_ikan=str(row.kelompok_ikan),
                        jenis_ikan=str(row.jenis_ikan),
                        komoditas=str(row.komoditas),
                        volume_ton=_r(row.volume_ton),
                        nilai_rp=_r(row.nilai_rp, 2),
                        harga_per_kg=_f(row.harga_per_kg),
                        row_count=_i(row.row_count),
                    )
                )
            return ExplorerResponse(
                filters=spec.echo(self.years),
                scope=self._scope(df, spec),
                page=page,
                page_size=page_size,
                total=total,
                total_pages=total_pages,
                sorting=[{"id": column, "desc": direction == "desc"} for column, direction in sort_columns],
                search=search.strip(),
                rows=rows,
                columns=EXPLORER_COLUMNS,
            )

        return self._cached(key, build)

    @staticmethod
    def _parse_sorting(sorting: str) -> list[tuple[str, str]]:
        if not sorting:
            return []
        parsed: list[tuple[str, str]] = []
        for part in sorting.split(","):
            bits = part.strip().split(":")
            if not bits or not bits[0]:
                continue
            column = bits[0].strip()
            if column not in SORTABLE:
                continue
            direction = "desc" if len(bits) > 1 and bits[1].lower().startswith("desc") else "asc"
            parsed.append((column, direction))
        return parsed

    def export_csv(
        self,
        spec: FilterSpec,
        *,
        search: str = "",
        sorting: str = "",
    ) -> str:
        df = self.filtered(spec)
        if search.strip():
            needle = search.strip()
            mask = pd.Series(False, index=df.index)
            for column in SEARCHABLE:
                mask = mask | df[column].astype(str).str.contains(
                    needle, case=False, regex=False, na=False
                )
            df = df[mask]
        sort_columns = self._parse_sorting(sorting)
        if sort_columns:
            df = df.sort_values(
                [column for column, _ in sort_columns],
                ascending=[direction == "asc" for _, direction in sort_columns],
                kind="stable",
            )
        columns = [column["key"] for column in EXPLORER_COLUMNS]
        labels = {column["key"]: column["label"] for column in EXPLORER_COLUMNS}
        out = df[columns].rename(columns=labels)
        return out.to_csv(index=False)


store = DataStore()
