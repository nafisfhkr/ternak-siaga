from fastapi.testclient import TestClient

from app.main import app


def test_health_contract() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json()["features"] == {"peternak_portal": False, "location_awareness": False}
    assert response.json()["plan_mode"] == "SIMULATION"


def test_unimplemented_route_is_not_fake_success() -> None:
    response = TestClient(app).get("/api/plans/evaluate")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
