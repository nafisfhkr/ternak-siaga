import json
import socket
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.services.contracts import (
    LivestockGroup,
    LocationEvidence,
    MagmaSnapshot,
    Plan,
    Shelter,
    Vehicle,
)

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


@pytest.fixture
def no_outbound_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """Blokir koneksi non-lokal; loopback diperlukan TestClient/anyio di Windows."""

    original_connect = socket.socket.connect
    original_connect_ex = socket.socket.connect_ex
    original_create_connection = socket.create_connection

    def is_local(address) -> bool:
        host = address[0] if isinstance(address, (tuple, list)) else address
        return host in {"127.0.0.1", "::1", "localhost"}

    def guarded(original, self, address, *args, **kwargs):
        if not is_local(address):
            raise AssertionError("Outbound network dilarang pada tes mock/foundation")
        return original(self, address, *args, **kwargs)

    def guarded_create(address, *args, **kwargs):
        if not is_local(address):
            raise AssertionError("Outbound network dilarang pada tes mock/foundation")
        return original_create_connection(address, *args, **kwargs)

    monkeypatch.setattr(socket.socket, "connect", lambda self, address, *a, **kw: guarded(original_connect, self, address, *a, **kw))
    monkeypatch.setattr(
        socket.socket,
        "connect_ex",
        lambda self, address, *a, **kw: guarded(original_connect_ex, self, address, *a, **kw),
    )
    monkeypatch.setattr(socket, "create_connection", guarded_create)


def load(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def test_fixtures_are_synthetic_and_valid() -> None:
    magma = MagmaSnapshot.model_validate_json((FIXTURES / "magma_mock.json").read_text(encoding="utf-8"))
    location = LocationEvidence.model_validate_json((FIXTURES / "location_awareness_mock.json").read_text(encoding="utf-8"))
    inventory = load("inventory_mock.json")
    plan = Plan.model_validate(load("plan_mock.json"))
    assert magma.source.attribution is None
    assert "SIMULASI" in magma.source.source_label
    assert magma.status_level is magma.recommendation_text is None
    assert magma.plan_mode == "SIMULATION"
    assert location.status == "UNKNOWN" and location.needs_operator_review
    assert "SIMULASI" in inventory["source_label"]
    assert plan.source_modes.plan_mode == "SIMULATION"
    assert "SIMULASI" in plan.directive_note
    for key, dto in (("groups", LivestockGroup), ("vehicles", Vehicle), ("shelters", Shelter)):
        for item in inventory[key]:
            dto.model_validate(item)


def test_health_has_no_outbound_request(no_outbound_network: None) -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json()["magma_source_mode"] == "MOCK"


def test_mock_mode_requires_no_credentials(no_outbound_network: None) -> None:
    settings = get_settings()
    assert settings.use_magma_mock is True
    assert settings.magma_app_id == ""
    assert settings.magma_secret_key == ""


def test_frontend_never_receives_magma_credentials() -> None:
    frontend_env = (Path(__file__).resolve().parents[2] / "frontend" / ".env.example").read_text(encoding="utf-8")
    assert "NEXT_PUBLIC_MAGMA" not in frontend_env
    assert "SECRET" not in frontend_env
    assert "NEXT_PUBLIC_API_BASE_URL" in frontend_env
