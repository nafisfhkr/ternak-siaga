from functools import lru_cache
from typing import Literal

from pydantic import model_validator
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
