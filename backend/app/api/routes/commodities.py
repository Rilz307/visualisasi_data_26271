"""Commodity intelligence endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import filter_params
from app.models.schemas import CommoditiesResponse
from app.services.analytics import FilterSpec, store

router = APIRouter(tags=["commodities"])


@router.get("/commodities", response_model=CommoditiesResponse)
def get_commodities(spec: FilterSpec = Depends(filter_params)) -> CommoditiesResponse:
    """Treemap hierarchy, dual-metric rankings, and price efficiency."""
    return store.commodities(spec)
