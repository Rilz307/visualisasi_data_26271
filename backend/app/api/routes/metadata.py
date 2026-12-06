"""Metadata, filter options, and data-quality audit endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.models.schemas import AuditResponse, MetadataResponse
from app.services.analytics import store

router = APIRouter(tags=["metadata"])


@router.get("/metadata", response_model=MetadataResponse)
def get_metadata() -> MetadataResponse:
    """Filter options, coverage by year, dataset features, and audit report."""
    return store.metadata()


@router.get("/audit", response_model=AuditResponse)
def get_audit() -> AuditResponse:
    """Full ETL audit report: raw/clean rows, units, corrections, and checks."""
    return AuditResponse(audit=store.audit)
