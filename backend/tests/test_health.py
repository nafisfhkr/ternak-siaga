import json
from datetime import datetime

from fastapi.testclient import TestClient
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.main import app, http_error


def test_health_contract() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "ternaksiaga-api"
    assert payload["magma_source_mode"] == "MOCK"
    assert payload["inventory_source_mode"] == "SIMULATION"
    assert payload["plan_mode"] == "SIMULATION"
    assert payload["features"] == {"peternak_portal": False, "location_awareness": False}
    timestamp = datetime.fromisoformat(payload["timestamp"])
    assert timestamp.tzinfo is not None


def test_unimplemented_route_is_not_fake_success() -> None:
    response = TestClient(app).get("/api/this-route-does-not-exist")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert response.json()["error"]["details"] == {}


def test_http_error_uses_contract_code_and_keeps_protocol_headers() -> None:
    exc = StarletteHTTPException(status_code=429, detail="Retry nanti", headers={"Retry-After": "5"})
    response = http_error(None, exc)
    assert response.status_code == 429
    assert response.headers["retry-after"] == "5"
    assert json.loads(response.body)["error"]["code"] == "RATE_LIMITED"


def test_unmapped_http_status_does_not_expose_detail_as_internal_error() -> None:
    exc = StarletteHTTPException(status_code=405, detail="Method Not Allowed")
    response = http_error(None, exc)
    assert json.loads(response.body)["error"]["code"] == "VALIDATION_ERROR"
