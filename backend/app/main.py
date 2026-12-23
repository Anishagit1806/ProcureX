"""ProcureX FastAPI application entrypoint (Stage 1 scaffold).

Stage 2 will wire PostgreSQL models, dependency injection, and modular API routers.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI-Powered Procurement Decision Support and Supplier Risk Prediction System "
        "for the Automobile and Automotive Industry."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", tags=["System"])
def read_root():
    return {
        "application": settings.app_name,
        "version": settings.app_version,
        "stage": "Stage 1 - Workspace and Setup",
        "docs_url": "/docs",
    }


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "environment": settings.app_env,
        "dataset_dir_exists": settings.resolved_dataset_dir.exists(),
        "database_configured": bool(settings.database_url),
        "twelve_data_configured": bool(settings.twelve_data_api_key),
    }
