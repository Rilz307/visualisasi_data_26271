"""Application configuration and dataset paths."""

from __future__ import annotations

import os
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = BACKEND_DIR / "data" / "raw"
PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
CLEAN_PARQUET = PROCESSED_DIR / "kkp_clean.parquet"
AUDIT_JSON = PROCESSED_DIR / "audit_report.json"

API_PREFIX = "/api"
APP_NAME = "KKP Fisheries Intelligence API"
APP_VERSION = "1.0.0"

# Comma-separated list. Defaults cover the local Next.js dev server.
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

DEFAULT_PAGE_SIZE = 50
MAX_PAGE_SIZE = 500
CACHE_SIZE = 256

# A commodity/region needs at least this much volume to enter price-efficiency
# rankings. It is relative so that the threshold adapts to the active filter.
PRICE_MIN_VOLUME_SHARE = float(os.getenv("PRICE_MIN_VOLUME_SHARE", "0.0005"))
PRICE_MIN_VOLUME_ABS = float(os.getenv("PRICE_MIN_VOLUME_ABS", "1.0"))


def ensure_directories() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
