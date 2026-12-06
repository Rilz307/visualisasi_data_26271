"""Regional performance, drill-down, and disparity endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import filter_params
from app.models.schemas import RegionalResponse
from app.services.analytics import FilterSpec, store

router = APIRouter(tags=["regional"])


@router.get("/regional", response_model=RegionalResponse)
def get_regional(spec: FilterSpec = Depends(filter_params)) -> RegionalResponse:
    """Province/kabupaten leaderboards, map, and concentration analysis."""
    return store.regional(spec)
