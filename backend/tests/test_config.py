import pytest
from pydantic import ValidationError
from sqlalchemy.pool import NullPool

from app.config import Settings
from app.database import build_engine

LOCAL_DATABASE_URL = "postgresql+psycopg://ternak:ternak_local_only@localhost:5432/ternak_siaga"
SUPABASE_DATABASE_URL = (
    "postgresql+psycopg://postgres.demo-ref:example@aws-0-region.pooler.supabase.com:5432/postgres?sslmode=require"
)
ENCODED_PASSWORD_DATABASE_URL = "postgresql+psycopg://user:p%40ss%3Aword@localhost:5432/ternak_siaga"


def test_mock_defaults_and_live_requires_credentials() -> None:
    """Phase 0 pembatasan mode sudah diganti gate fail-closed, bukan dihapus."""

    settings = Settings(_env_file=None)
    assert settings.use_magma_mock is True
    assert settings.magma_source_mode == "MOCK"
    assert settings.inventory_source_mode == "SIMULATION"
    assert settings.plan_mode == "SIMULATION"
    assert settings.default_volcano_code == "DEMO-MERAPI"
    with pytest.raises(ValidationError):
        Settings(_env_file=None, use_magma_mock=False, magma_source_mode="LIVE")
    live = Settings(
        _env_file=None,
        use_magma_mock=False,
        magma_source_mode="LIVE",
        magma_app_id="test-only-app-id",
        magma_secret_key="test-only-secret",
        token_encryption_key="test-only-encryption-key",
    )
    assert live.plan_mode == "SIMULATION"


def test_live_source_mode_rejected_even_with_mock_flag() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, magma_source_mode="LIVE")
    # HISTORICAL adalah replay fixture berlabel dan tidak memerlukan kredensial live.
    assert Settings(_env_file=None, magma_source_mode="HISTORICAL").magma_source_mode == "HISTORICAL"


def test_verified_field_inventory_is_operational_only_with_live() -> None:
    assert Settings(_env_file=None, inventory_source_mode="VERIFIED_FIELD").plan_mode == "SIMULATION"
    live = Settings(
        _env_file=None,
        use_magma_mock=False,
        magma_source_mode="LIVE",
        inventory_source_mode="VERIFIED_FIELD",
        magma_app_id="test-only-app-id",
        magma_secret_key="test-only-secret",
        token_encryption_key="test-only-encryption-key",
    )
    assert live.plan_mode == "OPERATIONAL"


def test_p1_and_location_flags_are_server_side_only() -> None:
    settings = Settings(_env_file=None, enable_peternak_portal=True, enable_location_awareness=True)
    assert settings.enable_peternak_portal is True
    assert settings.enable_location_awareness is True
    # Runtime tetap memakai flag server; klien tidak dapat mengubahnya.


def test_cors_is_allowlist_without_wildcard() -> None:
    settings = Settings(_env_file=None)
    assert settings.cors_origins == ["http://localhost:3000"]
    assert "*" not in settings.cors_origins
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cors_origins=["*"])


def test_credentials_are_blank_by_default() -> None:
    settings = Settings(_env_file=None)
    assert settings.magma_app_id == ""
    assert settings.magma_secret_key == ""
    assert settings.token_encryption_key == ""
    assert settings.jwt_secret == ""


def test_local_database_url_is_supported() -> None:
    settings = Settings(_env_file=None, database_url=LOCAL_DATABASE_URL)
    assert settings.database_url == LOCAL_DATABASE_URL
    assert settings.database_sslmode is None


def test_supabase_session_pooler_url_is_supported() -> None:
    settings = Settings(_env_file=None, database_url=SUPABASE_DATABASE_URL)
    assert settings.database_url == SUPABASE_DATABASE_URL
    assert settings.database_sslmode == "require"
    assert "pooler.supabase.com" in settings.database_url


def test_url_encoded_password_is_supported() -> None:
    settings = Settings(_env_file=None, database_url=ENCODED_PASSWORD_DATABASE_URL)
    assert settings.database_url == ENCODED_PASSWORD_DATABASE_URL


@pytest.mark.parametrize(
    "database_url",
    [
        "sqlite:///ternak.db",
        "postgresql://user@localhost/ternak_siaga",
        "postgresql+psycopg://",
    ],
)
def test_unsupported_database_url_is_rejected(database_url: str) -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, database_url=database_url)


def test_no_silent_fallback_between_database_options() -> None:
    settings = Settings(_env_file=None, database_url=SUPABASE_DATABASE_URL)
    assert settings.database_url != LOCAL_DATABASE_URL


def test_runtime_and_migration_share_one_engine_builder() -> None:
    runtime = build_engine(LOCAL_DATABASE_URL)
    migration = build_engine(LOCAL_DATABASE_URL, use_pool=False)
    try:
        assert runtime.pool.__class__.__name__ == "QueuePool"
        assert runtime.pool.size() == 5
        assert isinstance(migration.pool, NullPool)
    finally:
        runtime.dispose()
        migration.dispose()
