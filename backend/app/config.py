from functools import lru_cache
from typing import Literal
from urllib.parse import parse_qs, urlparse

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://ternak:ternak_local_only@localhost:5432/ternak_siaga"
    magma_app_id: str = ""
    magma_secret_key: str = ""
    token_encryption_key: str = ""
    jwt_secret: str = ""
    default_volcano_code: str = "DEMO-MERAPI"
    use_magma_mock: bool = True
    magma_source_mode: Literal["MOCK", "LIVE", "HISTORICAL"] = "MOCK"
    inventory_source_mode: Literal["SIMULATION", "VERIFIED_FIELD"] = "SIMULATION"
    enable_peternak_portal: bool = False
    enable_location_awareness: bool = False
    cors_origins: list[str] = ["http://localhost:3000"]

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        """Satu format URL untuk PostgreSQL lokal maupun Supabase hosted PostgreSQL."""
        parsed = urlparse(value)
        if parsed.scheme != "postgresql+psycopg":
            raise ValueError("DATABASE_URL wajib memakai driver postgresql+psycopg")
        if not parsed.hostname:
            raise ValueError("DATABASE_URL wajib menyertakan host")
        return value

    @property
    def database_sslmode(self) -> str | None:
        """Nilai sslmode pada URL; None berarti tidak ditentukan (konfigurasi lokal)."""
        return parse_qs(urlparse(self.database_url).query).get("sslmode", [None])[0]

    @model_validator(mode="after")
    def phase_zero_is_mock_only(self) -> "Settings":
        if not self.use_magma_mock or self.magma_source_mode != "MOCK":
            raise ValueError("Phase 0 hanya mendukung mode MOCK; live gate belum tersedia")
        if self.inventory_source_mode != "SIMULATION":
            raise ValueError("Phase 0 hanya mendukung inventaris SIMULATION")
        if self.enable_peternak_portal or self.enable_location_awareness:
            raise ValueError("Fitur P1 dan Location Awareness belum aktif pada Phase 0")
        return self

    @property
    def plan_mode(self) -> str:
        return "SIMULATION"


@lru_cache
def get_settings() -> Settings:
    return Settings()
