"""MAGMA token lifecycle: reservasi attempt, enkripsi Fernet, dan reuse.

Maksimum satu percobaan login per 3600 detik per kredensial, termasuk gagal,
timeout, restart, dan konkurensi. Reservasi di-commit SEBELUM request outbound
dan tidak di-rollback hanya karena request gagal.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
from datetime import UTC, date, datetime, time
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import Settings
from app.errors import ApiError
from app.models import MagmaToken
from app.services.magma_transport import MagmaTransport, MagmaTransportError

CREDENTIAL_SCOPE = "team-magma-credential"
LOGIN_PATH = "/data/api/login/stakeholder"
ATTEMPT_COOLDOWN_SEC = 3600
_login_lock = asyncio.Lock()


class MagmaAuthCooldown(MagmaTransportError):
    def __init__(self, retry_after: int) -> None:
        super().__init__("MAGMA login masih dalam masa tunggu.")
        self.retry_after = retry_after


def _fernet(settings: Settings) -> Fernet:
    if not settings.token_encryption_key:
        raise ApiError(
            500,
            "INTERNAL_ERROR",
            "Enkripsi token MAGMA tidak tersedia karena kunci belum dikonfigurasi.",
        )
    digest = hashlib.sha256(settings.token_encryption_key.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def _parse_expiry(value: Any) -> datetime | None:
    """`expired_at` dokumen resmi berupa tanggal; akhir hari itu dalam UTC."""

    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
    try:
        parsed_date = date.fromisoformat(str(value)[:10])
    except ValueError:
        return None
    return datetime.combine(parsed_date, time.max, tzinfo=UTC)


class MagmaTokenManager:
    def __init__(self, session: Session, transport: MagmaTransport, settings: Settings) -> None:
        self.session = session
        self.transport = transport
        self.settings = settings

    def _row(self, *, for_update: bool = False):
        statement = select(MagmaToken).where(MagmaToken.credential_scope == CREDENTIAL_SCOPE)
        if for_update:
            statement = statement.with_for_update()
        row = self.session.execute(statement).scalar_one_or_none()
        if row is None:
            try:
                with self.session.begin_nested():
                    row = MagmaToken(credential_scope=CREDENTIAL_SCOPE)
                    self.session.add(row)
            except IntegrityError:
                row = self.session.execute(statement).scalar_one_or_none()
        return row

    def cached_token(self) -> str | None:
        row = self._row()
        if row is None or not row.encrypted_token:
            return None
        if row.expires_at is not None and row.expires_at <= datetime.now(UTC):
            return None
        try:
            return _fernet(self.settings).decrypt(row.encrypted_token.encode()).decode()
        except (InvalidToken, ValueError) as exc:
            raise MagmaTransportError("Token MAGMA tersimpan tidak dapat didekripsi.") from exc

    async def ensure_token(self) -> str:
        # Fail-closed: tanpa kunci enkripsi tidak boleh ada attempt outbound.
        _fernet(self.settings)
        cached = self.cached_token()
        if cached:
            return cached
        async with _login_lock:
            cached = self.cached_token()
            if cached:
                return cached
            row = self._row(for_update=True)
            if row is None:
                raise MagmaTransportError("Scope kredensial MAGMA tidak tersedia.")
            now = datetime.now(UTC)
            if row.last_login_attempt_at is not None:
                elapsed = (now - row.last_login_attempt_at).total_seconds()
                if elapsed < ATTEMPT_COOLDOWN_SEC:
                    raise MagmaAuthCooldown(max(1, int(ATTEMPT_COOLDOWN_SEC - elapsed)))

            # Reservasi dipersist lebih dulu; kegagalan jaringan tidak membatalkannya.
            row.last_login_attempt_at = now
            self.session.commit()

            response = await self.transport.request(
                "POST",
                LOGIN_PATH,
                {"app_id": self.settings.magma_app_id, "secret_key": self.settings.magma_secret_key},
            )
            payload = response.payload if isinstance(response.payload, dict) else {}
            token = payload.get("token")
            if not isinstance(token, str) or not token:
                raise MagmaTransportError("Respons login MAGMA tidak memuat token.")
            row.encrypted_token = _fernet(self.settings).encrypt(token.encode()).decode()
            row.obtained_at = datetime.now(UTC)
            row.expires_at = _parse_expiry(payload.get("expired_at"))
            self.session.commit()
            return token
