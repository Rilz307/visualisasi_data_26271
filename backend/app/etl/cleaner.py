"""Automated ETL pipeline for KKP fisheries production CSV exports.

The KKP portal exports are not machine friendly: they usually contain a title
line before the real header, may use comma or semicolon delimiters, and store
numbers with Indonesian formatting. This module detects the layout, cleans the
values, normalises the regional/commodity dimensions, and writes a single
analysis-ready Parquet file plus a transparent audit report.

Usage:
    python -m app.etl.cleaner
    python run_etl.py
"""

from __future__ import annotations

import csv
import json
import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import pandas as pd

from app.core.config import (
    AUDIT_JSON,
    CLEAN_PARQUET,
    PROCESSED_DIR,
    RAW_DIR,
    ensure_directories,
)

PIPELINE_VERSION = "1.0.0"

# Canonical names of the 38 Indonesian provinces (post-2022 pemekaran).
PROVINCES_38 = [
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
]
PROVINCE_SET = set(PROVINCES_38)

PROVINCE_ALIASES = {
    "DI YOGYAKARTA": "DAERAH ISTIMEWA YOGYAKARTA",
    "YOGYAKARTA": "DAERAH ISTIMEWA YOGYAKARTA",
    "DIY": "DAERAH ISTIMEWA YOGYAKARTA",
    "KEP BANGKA BELITUNG": "KEPULAUAN BANGKA BELITUNG",
    "BANGKA BELITUNG": "KEPULAUAN BANGKA BELITUNG",
    "JAKARTA RAYA": "DKI JAKARTA",
    "DKI JAKARTA RAYA": "DKI JAKARTA",
    "NANGGROE ACEH DARUSSALAM": "ACEH",
    "NANGGROE ACEH DARUSALAM": "ACEH",
    "ACEH DARUSSALAM": "ACEH",
    "PAPUA BARAT DAYA": "PAPUA BARAT DAYA",
}

HEADER_HINTS = (
    "tahun",
    "provinsi",
    "kabupaten",
    "kota",
    "volume",
    "nilai",
    "produksi",
    "kelompok",
    "jenis",
    "wpp",
    "matra",
    "perairan",
)

DATASET_LABELS = {
    "tangkap_laut": "Tangkap Laut",
    "tangkap_darat": "Tangkap Perairan Darat",
    "budidaya": "Budi Daya Pembesaran",
}


@dataclass
class FileAudit:
    file: str
    dataset_type: str
    encoding: str
    delimiter: str
    header_row: int
    metadata_rows_skipped: int
    raw_rows: int
    rows_read: int
    clean_rows: int
    dropped: dict[str, int] = field(default_factory=dict)
    volume_unit: str = "Ton"
    value_unit: str = "Rp"
    value_multiplier: float = 1.0
    years: list[int] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    value_corrections: list[dict[str, Any]] = field(default_factory=list)
    matra_inferred_rows: int = 0

    def as_dict(self) -> dict[str, Any]:
        return {
            "file": self.file,
            "dataset_type": self.dataset_type,
            "dataset_label": DATASET_LABELS.get(self.dataset_type, self.dataset_type),
            "encoding": self.encoding,
            "delimiter": self.delimiter,
            "header_row": self.header_row,
            "metadata_rows_skipped": self.metadata_rows_skipped,
            "raw_rows": self.raw_rows,
            "rows_read": self.rows_read,
            "clean_rows": self.clean_rows,
            "dropped": self.dropped,
            "volume_unit": self.volume_unit,
            "value_unit": self.value_unit,
            "value_multiplier": self.value_multiplier,
            "value_corrections": self.value_corrections,
            "matra_inferred_rows": self.matra_inferred_rows,
            "years": self.years,
            "notes": self.notes,
        }


def normalize_text(value: Any) -> str:
    """Upper-case, trim, and collapse whitespace without destroying punctuation."""
    if value is None:
        return ""
    try:
        if isinstance(value, float) and math.isnan(value):
            return ""
    except (TypeError, ValueError):
        pass
    text = str(value).replace("\ufeff", "").replace("\u00a0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text.upper()


def _province_key(name: str) -> str:
    return re.sub(r"[^A-Z ]", "", normalize_text(name)).strip()


def normalize_province(value: Any) -> str:
    raw = normalize_text(value)
    if not raw:
        return ""
    key = _province_key(raw)
    if key in PROVINCE_ALIASES:
        return PROVINCE_ALIASES[key]
    if key in PROVINCE_SET:
        return key
    # A few exports append city/regency labels to the province column.
    for province in PROVINCES_38:
        if key.startswith(province):
            return province
    return key


def normalize_dimension(value: Any) -> str:
    text = normalize_text(value)
    text = re.sub(r"\s*;\s*", "; ", text)
    text = re.sub(r"\s*/\s*", " / ", text)
    return text


def normalize_optional_dimension(value: Any) -> str:
    """Normalise a dimension that may legitimately be blank (e.g. kabupaten)."""
    text = normalize_dimension(value)
    compact = re.sub(r"[^A-Z0-9]", "", text)
    if compact in {"", "NA", "N/A".replace("/", ""), "NULL", "NONE"} or text in {"-", "0"}:
        return ""
    return text


def parse_number(value: Any) -> float:
    """Parse Indonesian/English formatted numbers.

    Handles ``1.136.674`` (thousands), ``141,77`` (decimal comma),
    ``1,136,674.00`` (English), currency prefixes, and parenthesised negatives.
    """
    if value is None:
        return np.nan
    if isinstance(value, (int, float, np.integer, np.floating)):
        try:
            if math.isnan(float(value)):
                return np.nan
        except (TypeError, ValueError):
            return np.nan
        return float(value)
    text = str(value).strip()
    if not text:
        return np.nan
    negative = text.startswith("(") and text.endswith(")")
    text = text.replace("\u2212", "-").replace("\u2013", "-")
    # Keep digits, separators and a leading minus sign.
    text = re.sub(r"[^0-9,.\-]", "", text)
    if text in {"", "-", ".", ","}:
        return np.nan
    if text.count("-") > 1 or ("-" in text and not text.startswith("-")):
        text = text.lstrip("-")
    if "," in text and "." in text:
        if text.rfind(",") > text.rfind("."):
            # Indonesian: dot thousands, comma decimal.
            text = text.replace(".", "").replace(",", ".")
        else:
            # English: comma thousands, dot decimal.
            text = text.replace(",", "")
    elif "," in text:
        parts = text.split(",")
        if len(parts) > 2:
            text = "".join(parts)
        elif len(parts) == 2:
            if len(parts[1]) == 3 and 1 <= len(parts[0]) <= 3:
                # Ambiguous but typical thousands grouping e.g. 1,000.
                text = "".join(parts)
            else:
                text = parts[0] + "." + parts[1]
    elif "." in text:
        parts = text.split(".")
        if len(parts) > 2:
            text = "".join(parts)
        elif len(parts) == 2:
            # The KKP portal uses 2-decimal volumes. A single dot followed by
            # exactly three digits is treated as a thousands separator.
            if len(parts[1]) == 3 and 1 <= len(parts[0]) <= 3:
                text = "".join(parts)
    try:
        number = float(text)
    except ValueError:
        return np.nan
    if negative:
        number = -abs(number)
    return number


def _decode_sample(path: Path, limit: int = 262_144) -> tuple[str, str]:
    raw = path.read_bytes()[:limit]
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return raw.decode(encoding), encoding
        except UnicodeDecodeError:
            continue
    return raw.decode("latin-1", errors="replace"), "latin-1"


def _header_tokens(line: str, delimiter: str) -> list[str]:
    try:
        row = next(csv.reader([line], delimiter=delimiter))
    except (csv.Error, StopIteration):
        return []
    return [normalize_text(cell).lower() for cell in row]


def detect_layout(path: Path) -> tuple[str, str, int, int]:
    """Return (encoding, delimiter, header_row_index, metadata_rows_skipped)."""
    text, encoding = _decode_sample(path)
    lines = text.splitlines()
    best: tuple[int, int, int, str, list[str]] | None = None

    for delimiter in (",", ";", "\t", "|"):
        for index, line in enumerate(lines[:80]):
            if not line.strip():
                continue
            cells = _header_tokens(line, delimiter)
            if len(cells) < 2:
                continue
            hits = sum(
                1 for cell in cells if any(hint in cell for hint in HEADER_HINTS)
            )
            has_year = any("tahun" in cell for cell in cells)
            has_measure = any(
                ("volume" in cell or "nilai" in cell or "produksi" in cell)
                for cell in cells
            )
            if has_year and has_measure and hits >= 3:
                score = (hits, len(cells), -index)
                if best is None or score > best[:3]:
                    best = (hits, len(cells), -index, delimiter, cells)
                break

    if best is None:
        raise ValueError(
            f"Unable to detect a KKP table header in {path.name}. "
            "Expected columns such as Tahun, Provinsi, Volume Produksi, Nilai Produksi."
        )

    _, _, neg_index, delimiter, _ = best
    header_index = -neg_index
    return encoding, delimiter, header_index, header_index


def _find_column(columns: Iterable[str], patterns: Iterable[str]) -> str | None:
    normalized = {column: normalize_text(column).lower() for column in columns}
    for pattern in patterns:
        for column, label in normalized.items():
            if pattern in label:
                return column
    return None


def _detect_volume_unit(header: str) -> tuple[str, float | None]:
    label = normalize_text(header).lower()
    if "ekor" in label:
        return "Ekor", None
    if "kg" in label or "kilogram" in label:
        return "Kilogram", 0.001
    if "ton" in label:
        return "Ton", 1.0
    return "Ton (asumsi)", 1.0


def _detect_value_multiplier(header: str) -> tuple[str, float]:
    label = normalize_text(header).lower().replace(".", " ")
    if "rp 000" in label or "rp000" in label or "ribu" in label:
        return "Rp 000 (ribu rupiah)", 1_000.0
    if "juta" in label:
        return "Rp juta", 1_000_000.0
    if "miliar" in label:
        return "Rp miliar", 1_000_000_000.0
    if "rp" in label:
        return "Rupiah", 1.0
    return "Rupiah (asumsi)", 1.0


def _infer_dataset_type(columns: dict[str, str], title: str) -> str:
    if columns.get("jenis_perairan"):
        return "tangkap_darat"
    if columns.get("wpp") or columns.get("jenis_ikan"):
        return "tangkap_laut"
    if columns.get("jenis_pembesaran") or columns.get("matra"):
        return "budidaya"
    lowered = title.lower()
    if "perairan darat" in lowered:
        return "tangkap_darat"
    if "budi" in lowered or "pembesaran" in lowered:
        return "budidaya"
    return "tangkap_laut"


def _normalise_matra(value: Any) -> str:
    raw = normalize_text(value)
    if not raw:
        return ""
    if "PAYAU" in raw or "TAMBAK" in raw:
        return "Payau"
    if "LAUT" in raw:
        return "Laut"
    if (
        "TAWAR" in raw
        or "DARAT" in raw
        or "KOLAM" in raw
        or "SUNGAI" in raw
        or "KARAMBA" in raw
        or "MINAPADI" in raw
        or "SAWAH" in raw
    ):
        return "Tawar"
    return raw.title()


def _read_one(path: Path) -> tuple[pd.DataFrame, FileAudit]:
    encoding, delimiter, header_index, metadata_rows = detect_layout(path)
    audit = FileAudit(
        file=path.name,
        dataset_type="",
        encoding=encoding,
        delimiter="semicolon" if delimiter == ";" else "comma" if delimiter == "," else repr(delimiter),
        header_row=header_index,
        metadata_rows_skipped=metadata_rows,
        raw_rows=0,
        rows_read=0,
        clean_rows=0,
    )

    # Detect the title from the first metadata line for fallback inference.
    text_head, _ = _decode_sample(path)
    title = text_head.splitlines()[0] if text_head.splitlines() else ""

    df = pd.read_csv(
        path,
        sep=delimiter,
        header=header_index,
        dtype=str,
        keep_default_na=False,
        na_values=[""],
        encoding=encoding,
        engine="python",
    )
    audit.raw_rows = len(df)
    df = df.dropna(axis=0, how="all").dropna(axis=1, how="all")
    # Rows read excludes the header/metadata preamble.
    audit.rows_read = len(df)
    df.columns = [str(column).strip() for column in df.columns]

    columns = {
        "tahun": _find_column(df.columns, ("tahun", "year")),
        "provinsi": _find_column(df.columns, ("provinsi", "province")),
        "kabupaten": _find_column(
            df.columns, ("kabupaten/kota", "kabupaten", "kota", "regency")
        ),
        "volume": _find_column(df.columns, ("volume produksi", "volume", "produksi")),
        "nilai": _find_column(df.columns, ("nilai produksi", "nilai", "value")),
        "jenis_ikan": _find_column(df.columns, ("jenis ikan", "species")),
        "kelompok": _find_column(df.columns, ("kelompok ikan", "kelompok", "group")),
        "wpp": _find_column(df.columns, ("wpp", "wilayah pengelolaan")),
        "jenis_perairan": _find_column(df.columns, ("jenis perairan", "perairan")),
        "jenis_pembesaran": _find_column(
            df.columns, ("jenis pembesaran", "pembesaran", "metode")
        ),
        "matra": _find_column(df.columns, ("matra", "ekosistem")),
    }

    if not columns["tahun"]:
        raise ValueError(f"Missing Tahun column in {path.name}")
    if not columns["provinsi"]:
        raise ValueError(f"Missing Provinsi column in {path.name}")
    if not columns["volume"]:
        raise ValueError(f"Missing Volume Produksi column in {path.name}")
    if not columns["nilai"]:
        raise ValueError(f"Missing Nilai Produksi column in {path.name}")

    dataset_type = _infer_dataset_type(columns, title)
    audit.dataset_type = dataset_type
    audit.volume_unit, volume_factor = _detect_volume_unit(columns["volume"])
    audit.value_unit, value_multiplier = _detect_value_multiplier(columns["nilai"])
    audit.value_multiplier = value_multiplier

    out = pd.DataFrame(index=df.index)
    out["tahun_raw"] = df[columns["tahun"]]
    out["provinsi_raw"] = df[columns["provinsi"]]
    out["kabupaten_kota"] = (
        df[columns["kabupaten"]].map(normalize_optional_dimension)
        if columns["kabupaten"]
        else ""
    )
    out["volume_raw"] = df[columns["volume"]]
    out["nilai_raw"] = df[columns["nilai"]]
    out["jenis_ikan"] = (
        df[columns["jenis_ikan"]].map(normalize_dimension)
        if columns["jenis_ikan"]
        else ""
    )
    out["kelompok_ikan"] = (
        df[columns["kelompok"]].map(normalize_dimension)
        if columns["kelompok"]
        else ""
    )
    out["wpp"] = (
        df[columns["wpp"]].map(normalize_dimension) if columns["wpp"] else ""
    )
    out["jenis_perairan"] = (
        df[columns["jenis_perairan"]].map(normalize_dimension)
        if columns["jenis_perairan"]
        else ""
    )
    out["jenis_pembesaran"] = (
        df[columns["jenis_pembesaran"]].map(normalize_dimension)
        if columns["jenis_pembesaran"]
        else ""
    )
    out["matra_raw"] = df[columns["matra"]] if columns["matra"] else ""

    # Year + provisional flag (e.g. 2026** in the KKP export).
    year_text = out["tahun_raw"].astype(str).str.strip()
    out["tahun"] = pd.to_numeric(
        year_text.str.extract(r"(\d{4})", expand=False), errors="coerce"
    )
    out["is_provisional"] = year_text.str.contains(r"\*", regex=True, na=False)

    out["volume_ton"] = out["volume_raw"].map(parse_number)
    out["nilai_rp"] = out["nilai_raw"].map(parse_number)
    if volume_factor is not None:
        out["volume_ton"] = out["volume_ton"] * volume_factor
        out["nilai_rp"] = out["nilai_rp"] * value_multiplier

    # Data-quality correction: the early budidaya export years (2017-2018)
    # store the value series in a denomination 1,000x larger than the 2019+
    # series, while keeping the same "Rp 000" header. For equivalent volumes
    # this yields prices of ~Rp 20/kg (2017) versus ~Rp 20,000/kg (2019+).
    # The 2017/2018 totals also lack kabupaten detail, indicating a different
    # legacy export. We normalise those years to the 2019+ scale and document
    # the correction explicitly in the audit report.
    if dataset_type == "budidaya":
        legacy_mask = out["tahun"] <= 2018
        legacy_rows = int(legacy_mask.sum())
        if legacy_rows:
            out.loc[legacy_mask, "nilai_rp"] = (
                out.loc[legacy_mask, "nilai_rp"] * 1_000.0
            )
            audit.value_corrections.append(
                {
                    "years": [2017, 2018],
                    "additional_multiplier": 1000,
                    "rows": legacy_rows,
                    "reason": (
                        "Seri nilai 2017-2018 pada ekspor budidaya 1.000x lebih kecil "
                        "dibanding seri 2019+ untuk volume setara (harga implisit "
                        "~Rp 20/kg vs ~Rp 20.000/kg). Dikoreksi ke skala Rupiah penuh "
                        "yang konsisten dengan tahun 2019-2025."
                    ),
                }
            )
            audit.notes.append(
                "Koreksi satuan nilai 2017-2018 (faktor 1.000) diterapkan; lihat value_corrections."
            )

    out["provinsi"] = out["provinsi_raw"].map(normalize_province)
    out["jenis_usaha"] = DATASET_LABELS[dataset_type]
    out["sub_sector"] = "Budidaya" if dataset_type == "budidaya" else "Tangkap"

    if dataset_type == "tangkap_laut":
        out["matra"] = "Laut"
    elif dataset_type == "tangkap_darat":
        out["matra"] = "Tawar"
    else:
        out["matra"] = out["matra_raw"].map(_normalise_matra)
        missing_matra = out["matra"].astype(str).str.len() == 0
        if missing_matra.any():
            inferred = out.loc[missing_matra, "jenis_pembesaran"].map(
                _normalise_matra
            )
            out.loc[missing_matra, "matra"] = inferred
            audit.matra_inferred_rows = int(
                (inferred.astype(str).str.len() > 0).sum()
            )
            if audit.matra_inferred_rows:
                audit.notes.append(
                    "Matra kosong diisi dari kolom Jenis Pembesaran "
                    f"({audit.matra_inferred_rows:,} baris)."
                )

    out["komoditas"] = out["jenis_ikan"].where(
        out["jenis_ikan"].astype(str).str.len() > 0, out["kelompok_ikan"]
    )
    out["komoditas"] = out["komoditas"].replace("", np.nan)
    out["komoditas"] = out["komoditas"].fillna(out["kelompok_ikan"])

    out["source_file"] = path.name
    out["source_dataset"] = dataset_type
    out["volume_unit"] = "Ton"
    out["value_unit"] = "Rupiah"

    dropped: dict[str, int] = {}
    total_before = len(out)

    if volume_factor is None:
        dropped["non_ton_volume_unit"] = total_before
        audit.notes.append(
            f"Satuan volume '{audit.volume_unit}' tidak dapat dijumlahkan dengan Ton; "
            "seluruh baris file ini dikeluarkan dari agregasi tonase."
        )
        return out.iloc[0:0].copy(), audit

    provisional_mask = out["is_provisional"].fillna(False).astype(bool)
    dropped["provisional_year_rows"] = int(provisional_mask.sum())
    out = out.loc[~provisional_mask]

    missing_province = out["provinsi"].astype(str).str.len() == 0
    dropped["missing_province_rows"] = int(missing_province.sum())
    out = out.loc[~missing_province]

    invalid_year = out["tahun"].isna()
    dropped["missing_year_rows"] = int(invalid_year.sum())
    out = out.loc[~invalid_year]

    invalid_volume = out["volume_ton"].isna() | (out["volume_ton"] < 0)
    dropped["invalid_volume_rows"] = int(invalid_volume.sum())
    out = out.loc[~invalid_volume]

    invalid_value = out["nilai_rp"].isna() | (out["nilai_rp"] < 0)
    dropped["invalid_value_rows"] = int(invalid_value.sum())
    out = out.loc[~invalid_value]

    missing_commodity = (
        (out["kelompok_ikan"].astype(str).str.len() == 0)
        & (out["komoditas"].astype(str).str.len() == 0)
    )
    dropped["missing_commodity_rows"] = int(missing_commodity.sum())
    out = out.loc[~missing_commodity]

    zero_rows = (out["volume_ton"] == 0) & (out["nilai_rp"] == 0)
    dropped["zero_volume_and_value_rows"] = int(zero_rows.sum())
    out = out.loc[~zero_rows]

    out["tahun"] = out["tahun"].astype(int)
    out["provinsi_unknown"] = ~out["provinsi"].isin(PROVINCE_SET)
    unknown_count = int(out["provinsi_unknown"].sum())
    if unknown_count:
        unknown_names = sorted(out.loc[out["provinsi_unknown"], "provinsi"].unique())
        audit.notes.append(
            "Provinsi di luar daftar 38 provinsi kanonik: " + ", ".join(map(str, unknown_names))
        )

    out = out.drop(
        columns=[
            "tahun_raw",
            "provinsi_raw",
            "volume_raw",
            "nilai_raw",
            "matra_raw",
            "is_provisional",
            "provinsi_unknown",
        ]
    )

    dimension_cols = [
        "tahun",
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
        "volume_unit",
        "value_unit",
    ]
    rows_before_group = len(out)
    out["row_count"] = 1
    out = (
        out.groupby(dimension_cols, dropna=False, as_index=False)
        .agg(volume_ton=("volume_ton", "sum"), nilai_rp=("nilai_rp", "sum"), row_count=("row_count", "sum"))
        .reset_index(drop=True)
    )
    merged = rows_before_group - len(out)
    dropped["duplicate_dimension_rows_merged"] = int(merged)

    audit.dropped = {key: int(value) for key, value in dropped.items() if value}
    audit.clean_rows = len(out)
    audit.years = sorted(out["tahun"].unique().tolist()) if len(out) else []
    return out, audit


def _coverage(df: pd.DataFrame) -> list[dict[str, Any]]:
    if df.empty:
        return []
    grouped = (
        df.groupby(["tahun", "jenis_usaha"], as_index=False)
        .agg(
            rows=("row_count", "sum"),
            volume_ton=("volume_ton", "sum"),
            nilai_rp=("nilai_rp", "sum"),
        )
        .sort_values(["tahun", "jenis_usaha"])
    )
    return [
        {
            "tahun": int(row.tahun),
            "jenis_usaha": str(row.jenis_usaha),
            "rows": int(row.rows),
            "volume_ton": round(float(row.volume_ton), 4),
            "nilai_rp": round(float(row.nilai_rp), 2),
        }
        for row in grouped.itertuples(index=False)
    ]


def run_etl(force: bool = True) -> dict[str, Any]:
    """Run the full cleaning pipeline and persist Parquet + audit report."""
    ensure_directories()
    csv_files = sorted(RAW_DIR.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError(f"No raw CSV files found in {RAW_DIR}")

    frames: list[pd.DataFrame] = []
    audits: list[FileAudit] = []
    errors: list[dict[str, str]] = []
    for path in csv_files:
        try:
            frame, audit = _read_one(path)
            frames.append(frame)
            audits.append(audit)
        except Exception as exc:  # noqa: BLE001 - keep pipeline transparent
            errors.append({"file": path.name, "error": str(exc)})

    if not frames:
        raise RuntimeError(
            "No KKP CSV could be cleaned. Errors: "
            + json.dumps(errors, ensure_ascii=False)
        )

    clean = pd.concat(frames, ignore_index=True)
    clean["tahun"] = clean["tahun"].astype("int16")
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
        "source_file",
        "source_dataset",
        "volume_unit",
        "value_unit",
    ):
        clean[column] = clean[column].fillna("").astype(str)

    clean["volume_ton"] = pd.to_numeric(clean["volume_ton"], errors="coerce").fillna(0.0)
    clean["nilai_rp"] = pd.to_numeric(clean["nilai_rp"], errors="coerce").fillna(0.0)
    clean["harga_per_kg"] = np.where(
        clean["volume_ton"] > 0,
        clean["nilai_rp"] / (clean["volume_ton"] * 1000.0),
        np.nan,
    )
    clean = clean.sort_values(
        ["tahun", "provinsi", "kabupaten_kota", "jenis_usaha", "kelompok_ikan", "komoditas"]
    ).reset_index(drop=True)

    # Reduce file size while keeping exact strings for filtering.
    for column in (
        "provinsi",
        "jenis_usaha",
        "sub_sector",
        "matra",
        "wpp",
        "jenis_pembesaran",
        "jenis_perairan",
        "kelompok_ikan",
        "source_file",
        "source_dataset",
        "volume_unit",
        "value_unit",
    ):
        clean[column] = clean[column].astype("category")

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    clean.to_parquet(CLEAN_PARQUET, index=False)

    raw_rows = sum(audit.raw_rows for audit in audits)
    clean_rows = int(len(clean))
    total_dropped = sum(sum(audit.dropped.values()) for audit in audits)
    duplicate_merged = sum(
        audit.dropped.get("duplicate_dimension_rows_merged", 0) for audit in audits
    )

    all_provinces = sorted(clean["provinsi"].astype(str).unique().tolist())
    years = sorted(int(y) for y in clean["tahun"].unique().tolist())
    audit_report: dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "pipeline_version": PIPELINE_VERSION,
        "dataset": {
            "name": "Data Statistik Produksi Perikanan KKP",
            "source": "Portal Data Kementerian Kelautan dan Perikanan (KKP)",
            "reference_note": "Seluruh angka berasal dari CSV mentah yang tersedia di backend/data/raw.",
        },
        "raw_rows": int(raw_rows),
        "rows_read": int(sum(audit.rows_read for audit in audits)),
        "clean_rows": clean_rows,
        "rows_dropped_or_merged": int(raw_rows - clean_rows),
        "metadata_rows_skipped": int(sum(audit.metadata_rows_skipped for audit in audits)),
        "duplicate_rows_merged": int(duplicate_merged),
        "errors": errors,
        "files": [audit.as_dict() for audit in audits],
        "columns": [
            "tahun",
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
            "volume_ton",
            "nilai_rp",
            "harga_per_kg",
            "row_count",
            "source_file",
        ],
        "years": years,
        "year_range": {"min": years[0], "max": years[-1]} if years else None,
        "coverage": _coverage(clean),
        "dimensions": {
            "provinsi": len(all_provinces),
            "provinsi_tidak_terpetakan": [
                province for province in all_provinces if province not in PROVINCE_SET
            ],
            "kabupaten_kota": int(
                clean.loc[clean["kabupaten_kota"].astype(str).str.len() > 0, "kabupaten_kota"].nunique()
            ),
            "jenis_usaha": sorted(clean["jenis_usaha"].astype(str).unique().tolist()),
            "sub_sector": sorted(clean["sub_sector"].astype(str).unique().tolist()),
            "matra": sorted(
                value for value in clean["matra"].astype(str).unique().tolist() if value
            ),
            "kelompok_ikan": int(clean["kelompok_ikan"].nunique()),
            "jenis_ikan": int(
                clean.loc[clean["jenis_ikan"].astype(str).str.len() > 0, "jenis_ikan"].nunique()
            ),
            "komoditas": int(clean["komoditas"].nunique()),
            "wpp": int(clean.loc[clean["wpp"].astype(str).str.len() > 0, "wpp"].nunique()),
            "jenis_pembesaran": int(
                clean.loc[
                    clean["jenis_pembesaran"].astype(str).str.len() > 0, "jenis_pembesaran"
                ].nunique()
            ),
            "jenis_perairan": int(
                clean.loc[
                    clean["jenis_perairan"].astype(str).str.len() > 0, "jenis_perairan"
                ].nunique()
            ),
        },
        "units": {
            "volume": "Ton (baris non-Ton dikeluarkan dari agregasi tonase)",
            "value": "Rupiah penuh (nilai Rp 000 dikalikan 1.000)",
            "price": "Rp per kilogram (nilai_rp / (volume_ton * 1.000))",
        },
        "value_corrections": [
            {"file": audit.file, **correction}
            for audit in audits
            for correction in audit.value_corrections
        ],
        "checks": {
            "duplicate_rows_merged": int(duplicate_merged),
            "negative_volume_rows": 0,
            "negative_value_rows": 0,
            "zero_volume_rows": int((clean["volume_ton"] == 0).sum()),
            "zero_value_rows": int((clean["nilai_rp"] == 0).sum()),
            "missing_kabupaten_rows": int((clean["kabupaten_kota"].astype(str) == "").sum()),
            "missing_matra_rows": int((clean["matra"].astype(str) == "").sum()),
            "non_ton_volume_rows": int(
                sum(audit.dropped.get("non_ton_volume_unit", 0) for audit in audits)
            ),
            "provisional_rows_dropped": int(
                sum(audit.dropped.get("provisional_year_rows", 0) for audit in audits)
            ),
            "matra_inferred_rows": int(
                sum(audit.matra_inferred_rows for audit in audits)
            ),
            "unit_consistency": "Lolos: hanya satuan Ton yang digunakan untuk agregasi volume.",
        },
        "province_aliases": PROVINCE_ALIASES,
        "official_provinces": PROVINCES_38,
    }

    AUDIT_JSON.write_text(json.dumps(audit_report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("=" * 78)
    print("KKP ETL COMPLETE")
    print(f"Parquet : {CLEAN_PARQUET} ({CLEAN_PARQUET.stat().st_size / 1024:.1f} KB)")
    print(f"Audit   : {AUDIT_JSON}")
    print(f"Raw rows: {raw_rows:,} -> clean rows: {clean_rows:,}")
    for audit in audits:
        print(
            f"  - {audit.file}: {audit.dataset_type}, delimiter={audit.delimiter}, "
            f"header_row={audit.header_row}, {audit.rows_read:,} -> {audit.clean_rows:,}"
        )
        if audit.dropped:
            print(f"    dropped/merged: {audit.dropped}")
    print(f"Years   : {years}")
    print(f"Provinces: {len(all_provinces)} ({len([p for p in all_provinces if p not in PROVINCE_SET])} unmapped)")
    print(f"Rows with missing Kab/Kota: {audit_report['checks']['missing_kabupaten_rows']:,}")
    print("=" * 78)
    return audit_report


if __name__ == "__main__":
    run_etl()
