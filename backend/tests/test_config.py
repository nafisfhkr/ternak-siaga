import pytest
from pydantic import ValidationError

from app.config import Settings


def test_mock_defaults_and_live_rejected() -> None:
    assert Settings(_env_file=None).plan_mode == "SIMULATION"
    with pytest.raises(ValidationError):
        Settings(_env_file=None, use_magma_mock=False, magma_source_mode="LIVE")


def test_p1_disabled() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, enable_peternak_portal=True)
