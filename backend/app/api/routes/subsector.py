"""Sub-sector structure and trend endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import filter_params
from app.models.schemas import SubSectorResponse
from app.services.analytics import FilterSpec, store

router = APIRouter(tags=["sub-sector"])


@router.get("/sub-sector", response_model=SubSectorResponse)
def get_sub_sector(spec: FilterSpec = Depends(filter_params)) -> SubSectorResponse:
    """Tangkap vs budidaya structure, efficiency, and multi-year trend."""
    return store.sub_sector(spec)
