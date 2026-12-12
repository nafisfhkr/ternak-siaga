"""Shared test wiring: local DTO tests plus explicit isolated-DB fixtures.

Tes tidak pernah menghubungi MAGMA/Supabase. Semua koneksi DB memakai
TEST_DATABASE_URL yang harus menunjuk ke PostgreSQL disposable lokal.
"""

import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")


class ScriptedTransport:
    """Transport HTTP injected, sepenuhnya offline; tidak membuka socket."""

    def __init__(self, responses: dict[tuple[str, str], list] | None = None) -> None:
        from app.services.magma_transport import TransportResponse

        self.responses = {
            key: list(value) for key, value in (responses or {}).items()
        }
        self.calls: list[tuple[str, str, dict, float]] = []
        self._response_type = TransportResponse

    async def request(self, method, url, params, headers, timeout_sec):
        from urllib.parse import urlparse

        self.calls.append((method, url, dict(params), timeout_sec))
        key = (method, urlparse(url).path)
        queued = self.responses.get(key)
        if queued:
            return queued.pop(0)
        return self._response_type(200, {}, {})


@pytest.fixture
def scripted_transport():
    return ScriptedTransport


@pytest.fixture
def magma_settings(test_settings, monkeypatch: pytest.MonkeyPatch):
    """Kredensial SINTETIS untuk tes; bukan kredensial MAGMA asli."""

    monkeypatch.setattr(test_settings, "magma_app_id", "test-only-app-id")
    monkeypatch.setattr(test_settings, "magma_secret_key", "test-only-secret-key")
    monkeypatch.setattr(
        test_settings,
        "token_encryption_key",
        "test-only-encryption-key-not-a-production-secret",
    )
    monkeypatch.setattr(test_settings, "magma_min_pacing_sec", 0.0)
    return test_settings


@pytest.fixture
def test_settings(monkeypatch: pytest.MonkeyPatch):
    """Secret uji disuntikkan ke objek settings bersama, bukan env global."""

    settings = get_settings()
    monkeypatch.setattr(settings, "jwt_secret", "test-only-jwt-secret-not-for-production-0123456789")
    monkeypatch.setattr(settings, "trusted_proxies", [])
    monkeypatch.setattr(settings, "use_magma_mock", True)
    monkeypatch.setattr(settings, "magma_source_mode", "MOCK")
    monkeypatch.setattr(settings, "inventory_source_mode", "SIMULATION")
    return settings


@pytest.fixture(scope="session")
def test_engine():
    if not TEST_DATABASE_URL:
        pytest.skip("TEST_DATABASE_URL belum disetel; DB test terisolasi diperlukan")
    engine = create_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(test_engine):
    """Baris dibersihkan sebelum tiap tes; skema berasal dari alembic head."""

    with Session(test_engine) as session:
        for table in reversed(Base.metadata.sorted_tables):
            session.execute(table.delete())
        session.commit()
        yield session
        session.rollback()
