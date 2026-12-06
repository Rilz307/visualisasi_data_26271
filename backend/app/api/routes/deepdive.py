"""Volume vs economic value deep-dive endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.api.deps import filter_params
from app.models.schemas import DeepDiveResponse
from app.services.analytics import FilterSpec, store

router = APIRouter(tags=["deep-dive"])


@router.get("/deep-dive", response_model=DeepDiveResponse)
def get_deep_dive(
    group_by: str = Query(
        "komoditas",
        pattern="^(komoditas|provinsi)$",
        description="Sudut pandang scatter: komoditas atau provinsi.",
    ),
    spec: FilterSpec = Depends(filter_params),
) -> DeepDiveResponse:
    """Quadrant scatter, province × commodity heatmap, and price outliers."""
    return store.deep_dive(spec, group_by=group_by)
