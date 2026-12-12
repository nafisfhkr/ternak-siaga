from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database import get_db
from app.main import app
from app.models import LivestockGroup, PlanningState, User
from app.services.auth_service import hash_password


def _client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


def _coordinator(db_session) -> User:
    user = User(
        username="staging-coordinator",
        password_hash=hash_password("coordinator-password-123"),
        role="coordinator",
        active=True,
    )
    db_session.add(user)
    db_session.commit()
    return user


def _group(db_session, settings) -> LivestockGroup:
    group = LivestockGroup(
        volcano_code=settings.default_volcano_code,
        inventory_source_mode=settings.inventory_source_mode,
        group_code="SIM-RAU-01",
        name="(SIMULASI) Kelompok uji",
        species="sapi",
        lat=-8.1,
        lng=114.0,
        verified_count=12,
        is_ready=True,
        priority=2,
        staging_revision=1,
        staging={
            "status": "PENDING_REVIEW",
            "staging_revision": 1,
            "reported_count": 15,
            "reported_is_ready": False,
            "reported_notes": "Uji staging",
            "reported_ready_at": "2026-12-11T00:00:00+00:00",
            "review_note": None,
        },
    )
    db_session.add(group)
    db_session.commit()
    return group


def _login(client, user):
    response = client.post(
        "/api/auth/login",
        json={"username": user.username, "password": "coordinator-password-123"},
    )
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_coordinator_accepts_staging_and_material_change_invalidates_planning_state(
    db_session, test_settings
):
    test_settings.enable_peternak_portal = True
    user = _coordinator(db_session)
    group = _group(db_session, test_settings)
    client = _client(db_session)
    try:
        response = client.post(
            f"/api/groups/{group.id}/accept-staging",
            headers=_login(client, user),
            json={"expected_staging_revision": 1, "review_note": "Dicek koordinator"},
        )
    finally:
        client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()["verified_count"] == 15
    assert response.json()["is_ready"] is False
    assert response.json()["staging"]["status"] == "ACCEPTED"
    assert response.json()["staging"]["staging_revision"] == 2
    state = db_session.scalar(
        select(PlanningState).where(
            PlanningState.volcano_code == test_settings.default_volcano_code,
            PlanningState.plan_mode == test_settings.plan_mode,
        )
    )
    assert state is not None
    assert state.inventory_revision == 1


def test_reject_staging_preserves_verified_values_and_does_not_invalidate_plan(
    db_session, test_settings
):
    test_settings.enable_peternak_portal = True
    user = _coordinator(db_session)
    group = _group(db_session, test_settings)
    client = _client(db_session)
    try:
        response = client.post(
            f"/api/groups/{group.id}/reject-staging",
            headers=_login(client, user),
            json={"expected_staging_revision": 1, "review_note": "Jumlah belum cocok"},
        )
    finally:
        client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()["verified_count"] == 12
    assert response.json()["is_ready"] is True
    assert response.json()["staging"]["status"] == "REJECTED"
    assert response.json()["staging"]["staging_revision"] == 2
    assert db_session.scalar(select(PlanningState.id)) is None


def test_stale_staging_revision_is_rejected_without_mutation(db_session, test_settings):
    test_settings.enable_peternak_portal = True
    user = _coordinator(db_session)
    group = _group(db_session, test_settings)
    client = _client(db_session)
    try:
        response = client.post(
            f"/api/groups/{group.id}/accept-staging",
            headers=_login(client, user),
            json={"expected_staging_revision": 0},
        )
    finally:
        client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "STAGING_CONFLICT"
    db_session.refresh(group)
    assert group.verified_count == 12
    assert group.staging["status"] == "PENDING_REVIEW"


def test_staging_review_is_disabled_with_peternak_portal(db_session, test_settings):
    test_settings.enable_peternak_portal = False
    user = _coordinator(db_session)
    group = _group(db_session, test_settings)
    client = _client(db_session)
    try:
        response = client.post(
            f"/api/groups/{group.id}/reject-staging",
            headers=_login(client, user),
            json={"expected_staging_revision": 1, "review_note": "Uji"},
        )
    finally:
        client.close()
        app.dependency_overrides.clear()

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "FEATURE_DISABLED"
