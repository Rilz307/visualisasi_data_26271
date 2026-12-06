"""Paginated data explorer and CSV export endpoints."""

from __future__ import annotations

import re

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import filter_params
from app.models.schemas import ExplorerResponse
from app.services.analytics import FilterSpec, store

router = APIRouter(tags=["explorer"])


@router.get("/explorer", response_model=ExplorerResponse)
def get_explorer(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    search: str = Query("", max_length=200),
    sorting: str = Query("", max_length=400),
    spec: FilterSpec = Depends(filter_params),
) -> ExplorerResponse:
    """Server-side pagination, search, and multi-column sorting."""
    return store.explorer(
        spec, page=page, page_size=page_size, search=search, sorting=sorting
    )


@router.get("/explorer/export")
def export_explorer(
    search: str = Query("", max_length=200),
    sorting: str = Query("", max_length=400),
    spec: FilterSpec = Depends(filter_params),
) -> Response:
    """CSV export of the filtered, searched, and sorted dataset."""
    csv_text = store.export_csv(spec, search=search, sorting=sorting)
    year = "semua" if spec.tahun is None else str(spec.tahun)
    filename = f"kkp_produksi_{year}.csv"
    filename = re.sub(r"[^A-Za-z0-9_.-]", "_", filename)
    return Response(
        content=("\ufeff" + csv_text).encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
