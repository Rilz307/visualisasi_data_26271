"""Executive overview endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import filter_params
from app.models.schemas import OverviewResponse
from app.services.analytics import FilterSpec, store

router = APIRouter(tags=["overview"])


@router.get("/overview", response_model=OverviewResponse)
def get_overview(spec: FilterSpec = Depends(filter_params)) -> OverviewResponse:
    """KPI, composition, province map, rankings, and dynamic insights."""
    return store.overview(spec)
