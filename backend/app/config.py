"""Centralized configuration for ProcureX backend loaded from .env."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_ROOT / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ProcureX API"
    app_env: str = "development"
    app_version: str = "0.1.0"
    debug: bool = True

    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/procurex_db"

    dataset_dir: str = "../dataset"
    model_dir: str = "./artifacts/models"
    report_dir: str = "./artifacts/reports"

    twelve_data_api_key: str = ""
    twelve_data_base_url: str = "https://api.twelvedata.com"

    default_currency: str = "USD"
    default_budget_limit: float = 5_000_000.0

    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def resolved_dataset_dir(self) -> Path:
        path = Path(self.dataset_dir)
        return path if path.is_absolute() else (BACKEND_ROOT / path).resolve()

    @property
    def resolved_model_dir(self) -> Path:
        path = Path(self.model_dir)
        return path if path.is_absolute() else (BACKEND_ROOT / path).resolve()

    @property
    def resolved_report_dir(self) -> Path:
        path = Path(self.report_dir)
        return path if path.is_absolute() else (BACKEND_ROOT / path).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
