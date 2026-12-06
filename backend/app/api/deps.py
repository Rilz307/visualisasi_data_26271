"""Shared FastAPI query dependencies."""

from __future__ import annotations

from fastapi import Query

from app.services.analytics import FilterSpec, store


def filter_params(
    tahun: str | None = Query(
        None,
        description="Tahun referensi (mis. 2025) atau 'all' untuk seluruh tahun.",
    ),
    provinsi: str | None = Query(
        None, description="Satu atau beberapa provinsi, dipisahkan '|'."
    ),
    kabupaten: str | None = Query(
        None, description="Satu atau beberapa kabupaten/kota, dipisahkan '|'."
    ),
    jenis_usaha: str | None = Query(
        None, description="Jenis usaha, dipisahkan '|'."
    ),
    sub_sector: str | None = Query(None, description="Tangkap atau Budidaya."),
    matra: str | None = Query(None, description="Laut, Payau, atau Tawar."),
    kelompok: str | None = Query(None, description="Kelompok ikan, dipisahkan '|'."),
    jenis_ikan: str | None = Query(None, description="Jenis ikan, dipisahkan '|'."),
) -> FilterSpec:
    return store.parse_filters(
        tahun=tahun,
        provinsi=provinsi,
        kabupaten=kabupaten,
        jenis_usaha=jenis_usaha,
        sub_sector=sub_sector,
        matra=matra,
        kelompok=kelompok,
        jenis_ikan=jenis_ikan,
    )
