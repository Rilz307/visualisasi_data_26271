"""FastAPI entrypoint for the KKP Fisheries Intelligence API."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import RedirectResponse

from app.api.routes import commodities, deepdive, explorer, metadata, overview, regional, subsector
from app.core.config import API_PREFIX, APP_NAME, APP_VERSION, CORS_ORIGINS
from app.models.schemas import HealthResponse
from app.services.analytics import store

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("kkp.api")


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info("Loading cleaned KKP dataset...")
    df = store.load()
    logger.info(
        "Dataset ready: %s rows, years %s, %s provinces.",
        f"{len(df):,}",
        store.years,
        df["provinsi"].nunique(),
    )
    yield
    logger.info("Shutting down KKP API.")


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description=(
        "API analitik Produksi Perikanan & Intelijen Komoditas KKP. "
        "Seluruh angka dihitung dari CSV mentah KKP yang dibersihkan oleh pipeline ETL "
        "`backend/app/etl/cleaner.py`; tidak ada data dummy."
    ),
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1024)

for router in (
    metadata.router,
    overview.router,
    subsector.router,
    commodities.router,
    regional.router,
    deepdive.router,
    explorer.router,
):
    app.include_router(router, prefix=API_PREFIX)


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url="/docs")

@app.get("/health", response_model=HealthResponse, tags=["health"])
@app.get(f"{API_PREFIX}/health", response_model=HealthResponse, tags=["health"])
def health() -> HealthResponse:
    df = store.load()
    return HealthResponse(
        status="ok",
        dataset_loaded=not df.empty,
        rows=int(len(df)),
        years=store.years,
        version=APP_VERSION,
    )
