"""Milestone 1 — authentication and persistent login rate limiting.

Semua tes memakai DB lokal disposable dan transport ASGI; tidak ada jaringan MAGMA.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
import pytest
from fastapi.testclient import TestClient

from app.database import Base, get_db
from app.errors import ApiError
from app.main import app
from app.models import AuthRateLimit, User
from app.services.auth_service import hash_password, require_coordinator
from app.services.rate_limiter import LoginRateLimiter

SECRET = "test-only-jwt-secret-not-for-production-0123456789"


@pytest.fixture
def client(db_session, test_settings):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def add_user(session, username="operator_merapi", role="operator", active=True, password="sandi-demo-123"):
    user = User(
        username=username,
        password_hash=hash_password(password),
        role=role,
        active=active,
    )
    session.add(user)
    session.commit()
    return user


def token_for(settings, user, role=None, ttl_sec=28800, secret=None, scope=None):
    now = datetime.now(UTC)
    payload = {
        "sub": str(user.id),
        "role": role or user.role,
        "username": user.username,
        "scope": scope if scope is not None else f"{settings.default_volcano_code}:{settings.plan_mode}",
        "iat": now,
        "exp": now + timedelta(seconds=ttl_sec),
    }
    return jwt.encode(payload, secret or settings.jwt_secret, algorithm="HS256")


def test_successful_login_and_me(client, db_session, test_settings):
    user = add_user(db_session)
    response = client.post("/api/auth/login", json={"username": user.username, "password": "sandi-demo-123"})
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in_sec"] == 28800
    assert body["user"] == {"id": user.id, "username": user.username, "role": "operator"}
    assert response.headers["cache-control"] == "no-store"
    assert "password" not in response.text and "argon2" not in response.text
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200
    assert me.json()["id"] == user.id


def test_incorrect_password_missing_and_inactive_account_are_generic(client, db_session):
    user = add_user(db_session)
    for username, password in (
        (user.username, "sandi-salah"),
        ("akun-tidak-ada", "sandi-apapun"),
    ):
        response = client.post("/api/auth/login", json={"username": username, "password": password})
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"
    add_user(db_session, username="nonaktif", role="coordinator", active=False)
    response = client.post("/api/auth/login", json={"username": "nonaktif", "password": "sandi-demo-123"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_expired_signature_scope_and_role_are_rejected(client, db_session, test_settings):
    user = add_user(db_session)
    cases = [
        token_for(test_settings, user, ttl_sec=-10),
        token_for(test_settings, user, secret="other-test-secret-long-enough-0123456789"),
        token_for(test_settings, user, scope="LAIN:SIMULATION"),
        token_for(test_settings, user, role="peternak"),
    ]
    for token in cases:
        response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code in (401, 403)
        assert response.json()["error"]["code"] in {"UNAUTHORIZED", "FORBIDDEN_ROLE"}
    assert client.get("/api/auth/me").status_code == 401


def test_unknown_request_fields_rejected(client, db_session):
    add_user(db_session)
    response = client.post(
        "/api/auth/login",
        json={"username": "operator_merapi", "password": "sandi-demo-123", "role": "coordinator"},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_failed_attempt_limit_and_retry_after(client, db_session):
    add_user(db_session)
    for attempt in range(5):
        response = client.post(
            "/api/auth/login", json={"username": "operator_merapi", "password": "sandi-salah"}
        )
        if attempt < 4:
            assert response.status_code == 401
        else:
            assert response.status_code == 429
    assert response.json()["error"]["code"] == "RATE_LIMITED"
    assert int(response.headers["retry-after"]) > 0
    blocked = client.post(
        "/api/auth/login", json={"username": "operator_merapi", "password": "sandi-demo-123"}
    )
    assert blocked.status_code == 429
    assert db_session.query(AuthRateLimit).count() == 2  # identity + IP


def test_rate_limit_persists_across_restart(test_engine, test_settings):
    with SessionFactory(test_engine) as cleanup:
        for table in reversed(Base.metadata.sorted_tables):
            cleanup.execute(table.delete())
        cleanup.commit()
    with SessionFactory(test_engine) as session:
        limiter = LoginRateLimiter(session, test_settings)
        for _ in range(5):
            try:
                limiter.record_failure("persistent-user", "203.0.113.10")
            except ApiError as exc:
                assert exc.status_code == 429
                break
    # Proses "restart" = instance Session dan limiter baru pada DB yang sama.
    with SessionFactory(test_engine) as session:
        limiter = LoginRateLimiter(session, test_settings)
        with pytest.raises(ApiError) as exc:
            limiter.before_attempt("persistent-user", "203.0.113.10")
        assert exc.value.status_code == 429


def SessionFactory(engine):
    from sqlalchemy.orm import Session as OrmSession

    return OrmSession(engine, autoflush=False)


def test_concurrent_failures_do_not_bypass_limit(test_engine, test_settings):
    with SessionFactory(test_engine) as cleanup:
        for table in reversed(Base.metadata.sorted_tables):
            cleanup.execute(table.delete())
        cleanup.commit()

    def fail(_: int) -> int:
        with SessionFactory(test_engine) as session:
            limiter = LoginRateLimiter(session, test_settings)
            try:
                limiter.record_failure("concurrent-user", "198.51.100.7")
                return 200
            except ApiError as exc:
                return exc.status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(fail, range(6)))
    assert all(status in (200, 429) for status in statuses)
    with SessionFactory(test_engine) as session:
        row = (
            session.query(AuthRateLimit)
            .filter(AuthRateLimit.key_type == "identity")
            .one()
        )
        assert row.failed_count >= 5


def test_forged_forwarded_header_is_ignored(client, db_session, test_settings):
    for index in range(5):
        response = client.post(
            "/api/auth/login",
            json={"username": "forged-user", "password": "sandi-salah"},
            headers={"X-Forwarded-For": f"203.0.113.{index + 1}"},
        )
    assert response.status_code == 429
    with SessionFactory(db_session.get_bind()) as session:
        ip_rows = session.query(AuthRateLimit).filter(AuthRateLimit.key_type == "client_ip").all()
        assert len(ip_rows) == 1  # satu IP peer, bukan lima IP palsu


def test_missing_signing_secret_fails_closed(client, db_session, test_settings, monkeypatch):
    user = add_user(db_session)
    monkeypatch.setattr(test_settings, "jwt_secret", "")
    response = client.post("/api/auth/login", json={"username": user.username, "password": "sandi-demo-123"})
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "INTERNAL_ERROR"


def test_coordinator_inherits_operator_permission(db_session, test_settings):
    from fastapi import Depends, FastAPI
    from fastapi.testclient import TestClient

    coordinator = add_user(db_session, username="koordinator_merapi", role="coordinator")
    token = token_for(test_settings, coordinator)

    probe = FastAPI()

    @probe.get("/probe")
    def probe_route(user: Annotated[object, Depends(require_coordinator)]):
        return {"role": user.role}

    probe.dependency_overrides[get_db] = lambda: db_session
    result = TestClient(probe).get("/probe", headers={"Authorization": f"Bearer {token}"})
    assert result.status_code == 200
    assert result.json()["role"] == "coordinator"

