from functools import lru_cache
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qs, urlparse

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Root .env is the single file source for the monorepo, independent of cwd.
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        extra="ignore",
    )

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

    # Security / lifecycle policy (internal decisions, not upstream quotas).
    staff_token_ttl_sec: int = Field(default=28800, gt=0)
    peternak_token_ttl_sec: int = Field(default=1800, gt=0)
    login_max_failed_attempts: int = Field(default=5, gt=0)
    login_window_sec: int = Field(default=900, gt=0)
    trusted_proxies: list[str] = []
    max_request_body_bytes: int = Field(default=262144, gt=0)
    magma_min_pacing_sec: float = Field(default=3.0, ge=0)
    magma_timeout_sec: float = Field(default=10.0, gt=0)
    magma_activity_ttl_sec: int = Field(default=300, gt=0)
    magma_refresh_cooldown_sec: int = Field(default=30, gt=0)
    location_evidence_ttl_sec: int = Field(default=86400, gt=0)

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

    @field_validator("cors_origins")
    @classmethod
    def validate_cors_allowlist(cls, value: list[str]) -> list[str]:
        if not value or "*" in value:
            raise ValueError("CORS_ORIGINS wajib berupa allowlist eksplisit tanpa wildcard")
        return value

    @property
    def database_sslmode(self) -> str | None:
        """Nilai sslmode pada URL; None berarti tidak ditentukan (konfigurasi lokal)."""
        return parse_qs(urlparse(self.database_url).query).get("sslmode", [None])[0]

    @model_validator(mode="after")
    def fail_closed_mode_configuration(self) -> "Settings":
        """Mode fitur boleh dikonfigurasi, tetapi LIVE menuntut kredensial lengkap.

        Tidak ada default secret yang tidak aman. Kredensial kosong membuat konfigurasi
        LIVE ditolak saat startup; fitur autentikasi tetap fail-closed bila JWT_SECRET
        kosong (diperiksa di service, bukan di sini agar /health tetap bebas secret).
        """
        if self.magma_source_mode == "LIVE":
            if self.use_magma_mock:
                raise ValueError("Mode LIVE tidak boleh bersamaan dengan USE_MAGMA_MOCK=true")
            if not (self.magma_app_id and self.magma_secret_key and self.token_encryption_key):
                raise ValueError("Mode LIVE memerlukan kredensial dan kunci enkripsi yang dikonfigurasi")
            if self.magma_min_pacing_sec < 3.0:
                raise ValueError("Mode LIVE memerlukan pacing MAGMA minimal 3 detik")
        return self

    @property
    def plan_mode(self) -> str:
        """OPERATIONAL hanya untuk LIVE + VERIFIED_FIELD; kombinasi lain SIMULATION."""
        if self.magma_source_mode == "LIVE" and self.inventory_source_mode == "VERIFIED_FIELD":
            return "OPERATIONAL"
        return "SIMULATION"


@lru_cache
def get_settings() -> Settings:
    return Settings()
