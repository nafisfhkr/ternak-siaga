import pytest
from pydantic import ValidationError

from app.config import Settings


def test_mock_defaults_and_live_rejected() -> None:
    settings = Settings(_env_file=None)
    assert settings.use_magma_mock is True
    assert settings.magma_source_mode == "MOCK"
    assert settings.inventory_source_mode == "SIMULATION"
    assert settings.plan_mode == "SIMULATION"
    assert settings.default_volcano_code == "DEMO-MERAPI"
    with pytest.raises(ValidationError):
        Settings(_env_file=None, use_magma_mock=False, magma_source_mode="LIVE")


def test_live_source_mode_rejected_even_with_mock_flag() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, magma_source_mode="LIVE")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, magma_source_mode="HISTORICAL")


def test_verified_field_inventory_rejected_on_foundation() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, inventory_source_mode="VERIFIED_FIELD")


def test_p1_disabled() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, enable_peternak_portal=True)


def test_location_awareness_live_disabled() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, enable_location_awareness=True)


def test_cors_is_allowlist_without_wildcard() -> None:
    settings = Settings(_env_file=None)
    assert settings.cors_origins == ["http://localhost:3000"]
    assert "*" not in settings.cors_origins


def test_credentials_are_blank_by_default() -> None:
    settings = Settings(_env_file=None)
    assert settings.magma_app_id == ""
    assert settings.magma_secret_key == ""
    assert settings.token_encryption_key == ""
    assert settings.jwt_secret == ""
