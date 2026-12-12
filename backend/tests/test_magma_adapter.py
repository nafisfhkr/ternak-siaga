"""Milestone 2/3 — MAGMA transport, token manager, adapter, cache, dan endpoints.

Seluruh outbound di-inject. Tidak ada test yang membuka koneksi ke PVMBG.
"""

import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from conftest import ScriptedTransport

from app.errors import ApiError
from app.models import MagmaToken
from app.services.magma_transport import (
    MagmaHttpError,
    MagmaTransport,
    MagmaTransportError,
    TransportResponse,
)
from app.services.token_manager import (
    CREDENTIAL_SCOPE,
    LOGIN_PATH,
    MagmaAuthCooldown,
    MagmaTokenManager,
)

LOGIN_URL = "https://vsi.esdm.go.id/data" + LOGIN_PATH


def basic_transport():
    return MagmaTransport(transport=ScriptedTransport(), min_pacing_sec=0.0)


def response(payload, status=200, headers=None):
    return TransportResponse(status, payload, headers or {})


def make_manager(db_session, magma_settings, scripted_transport, responses=None):
    from app.services.magma_transport import MagmaTransport

    fake = scripted_transport(responses or {})
    core = MagmaTransport(transport=fake, min_pacing_sec=0.0)
    return MagmaTokenManager(db_session, core, magma_settings), fake


def test_allowlist_rejects_unknown_paths_and_parameters(magma_settings):
    core = basic_transport()
    assert core.allowed_path("GET", "/data/api/v2/volcano/list")
    assert not core.allowed_path("GET", "/data/api/v2/hidden")
    assert not core.allowed_path("POST", "/data/api/v2/volcano/list")
    assert core.allowed_params("GET", "/data/api/v2/volcano/var/MER", {"page": 2})
    assert not core.allowed_params("GET", "/data/api/v2/volcano/var/MER", {"secret_key": "x"})
    assert not core.allowed_params("GET", "/data/api/public/geohazard/my-location", {"url": "evil"})
    with pytest.raises(MagmaTransportError):
        asyncio.run(core.request("GET", "/data/api/v2/hidden"))
    with pytest.raises(MagmaTransportError):
        asyncio.run(core.request("GET", "https://evil.example/data/api/v2/volcano/list"))


def test_transport_uses_fixed_host_bounded_timeout_and_no_redirect(magma_settings, scripted_transport):
    fake = scripted_transport({("GET", "/data/api/v2/volcano/list"): [response([], 200)]})
    core = MagmaTransport(transport=fake, min_pacing_sec=0.0, timeout_sec=7.5)
    result = asyncio.run(core.request("GET", "/data/api/v2/volcano/list"))
    assert result.status_code == 200
    method, url, params, timeout = fake.calls[0]
    assert method == "GET"
    assert url == "https://vsi.esdm.go.id/data/api/v2/volcano/list"
    assert params == {}
    assert timeout == 7.5


def test_login_reserves_attempt_and_encrypts_token(db_session, magma_settings, scripted_transport):
    manager, fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {("POST", LOGIN_PATH): [response({"token": "synthetic-bearer", "expired_at": "2026-12-12"})]},
    )
    token = asyncio.run(manager.ensure_token())
    assert token == "synthetic-bearer"
    row = db_session.query(MagmaToken).filter(MagmaToken.credential_scope == CREDENTIAL_SCOPE).one()
    assert "synthetic-bearer" not in row.encrypted_token
    assert row.last_login_attempt_at is not None
    assert row.obtained_at is not None
    assert row.expires_at is not None
    assert row.expires_at.astimezone(UTC).time() == datetime.max.time()
    assert len(fake.calls) == 1


def test_token_is_reused_without_second_login(db_session, magma_settings, scripted_transport):
    manager, _fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {("POST", LOGIN_PATH): [response({"token": "synthetic-bearer"})]},
    )
    assert asyncio.run(manager.ensure_token()) == "synthetic-bearer"
    second, second_fake = make_manager(db_session, magma_settings, scripted_transport)
    assert asyncio.run(second.ensure_token()) == "synthetic-bearer"
    assert len(second_fake.calls) == 0


def test_failed_login_reservation_survives_restart_and_blocks_retry(
    db_session, magma_settings, scripted_transport
):
    manager, fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {("POST", LOGIN_PATH): [response({"message": "unauthorized"}, 401)]},
    )
    with pytest.raises(MagmaHttpError) as exc:
        asyncio.run(manager.ensure_token())
    assert exc.value.status_code == 401
    assert len(fake.calls) == 1
    row = db_session.query(MagmaToken).one()
    assert row.last_login_attempt_at is not None
    assert row.encrypted_token is None

    restarted, restarted_fake = make_manager(db_session, magma_settings, scripted_transport)
    with pytest.raises(MagmaAuthCooldown):
        asyncio.run(restarted.ensure_token())
    assert len(restarted_fake.calls) == 0


def test_concurrent_login_makes_single_attempt(db_session, magma_settings, scripted_transport):
    manager, fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {("POST", LOGIN_PATH): [response({"token": "single-attempt-token"})]},
    )

    async def run():
        return await asyncio.gather(
            manager.ensure_token(),
            MagmaTokenManager(
                db_session, MagmaTransport(transport=fake, min_pacing_sec=0.0), magma_settings
            ).ensure_token(),
            manager.ensure_token(),
        )

    tokens = asyncio.run(run())
    assert all(token == "single-attempt-token" for token in tokens)
    assert len(fake.calls) == 1


def test_rate_limit_and_upstream_errors_do_not_trigger_relogin(
    db_session, magma_settings, scripted_transport
):
    manager, fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {("POST", LOGIN_PATH): [response({}, 429, {"retry-after": "17"})]},
    )
    with pytest.raises(MagmaHttpError) as exc:
        asyncio.run(manager.ensure_token())
    assert exc.value.retry_after == 17

    db_session.query(MagmaToken).delete()
    db_session.commit()
    manager, fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {
            ("POST", LOGIN_PATH): [response({"token": "ok-token"})],
            ("GET", "/data/api/v2/volcano/var"): [response({"message": "unauthorized"}, 401)],
        },
    )
    assert asyncio.run(manager.ensure_token()) == "ok-token"
    # Token tersimpan: 401 pada pemanggilan berikutnya tidak memicu login ulang.
    with pytest.raises(MagmaHttpError):
        asyncio.run(manager.transport.request("GET", "/data/api/v2/volcano/var"))
    assert len(fake.calls) == 2  # satu login, satu GET yang gagal; bukan login ulang


def test_missing_encryption_key_fails_closed(db_session, magma_settings, scripted_transport, monkeypatch):
    monkeypatch.setattr(magma_settings, "token_encryption_key", "")
    manager, fake = make_manager(db_session, magma_settings, scripted_transport)
    with pytest.raises(ApiError) as exc:
        asyncio.run(manager.ensure_token())
    assert exc.value.status_code == 500
    assert len(fake.calls) == 0


def test_expired_cached_token_requires_new_reservation(db_session, magma_settings, scripted_transport):
    manager, fake = make_manager(
        db_session,
        magma_settings,
        scripted_transport,
        {
            ("POST", LOGIN_PATH): [
                response({"token": "fresh-token", "expired_at": "2026-12-13"}),
                response({"token": "fresh-token", "expired_at": "2026-12-13"}),
            ]
        },
    )
    assert asyncio.run(manager.ensure_token()) == "fresh-token"
    row = db_session.query(MagmaToken).one()
    row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    row.last_login_attempt_at = datetime.now(UTC) - timedelta(seconds=3601)
    db_session.commit()
    assert asyncio.run(manager.ensure_token()) == "fresh-token"
    assert len(fake.calls) == 2  # login awal + login ulang setelah expiry
