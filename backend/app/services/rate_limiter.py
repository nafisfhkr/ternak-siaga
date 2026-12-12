"""Persistent login rate limiting untuk staff (per identity dan per trusted IP).

State disimpan di tabel `auth_rate_limits` yang sudah ada di migrasi 0001.
Kunci disimpan sebagai hash SHA-256, bukan plaintext username/IP. Counter
di-commit sebelum respons sehingga tetap bertahan setelah restart proses.
"""

from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import Settings
from app.errors import ApiError
from app.models import AuthRateLimit

IDENTITY = "identity"
CLIENT_IP = "client_ip"


def _key_hash(key_type: str, value: str) -> str:
    normalized = value.strip().lower()
    return hashlib.sha256(f"{key_type}:{normalized}".encode()).hexdigest()


def resolve_client_ip(request: Request, settings: Settings) -> str | None:
    """Hanya percaya X-Forwarded-For bila peer langsung adalah trusted proxy."""

    peer = request.client.host if request.client else None
    if peer and peer in settings.trusted_proxies:
        forwarded = request.headers.get("x-forwarded-for", "")
        first = forwarded.split(",", 1)[0].strip()
        if first:
            return first
    return peer


class LoginRateLimiter:
    def __init__(self, session: Session, settings: Settings) -> None:
        self.session = session
        self.settings = settings

    def _remaining_seconds(self, value: str | None, identity: str | None) -> int:
        keys = [k for k in (identity, value) if k]
        if not keys:
            return self.settings.login_window_sec
        now = datetime.now(UTC)
        remaining = self.settings.login_window_sec
        for key_type, key in ((IDENTITY, identity), (CLIENT_IP, value)):
            if not key:
                continue
            row = self.session.execute(
                select(AuthRateLimit).where(
                    AuthRateLimit.key_hash == _key_hash(key_type, key),
                    AuthRateLimit.key_type == key_type,
                )
            ).scalar_one_or_none()
            if row is None:
                continue
            expires = row.window_started_at + timedelta(seconds=self.settings.login_window_sec)
            if row.failed_count >= self.settings.login_max_failed_attempts and expires > now:
                remaining = min(remaining, max(1, int((expires - now).total_seconds())))
        return remaining

    def before_attempt(self, identity: str, client_ip: str | None) -> None:
        """Tolak lebih awal bila jendela masih aktif dan batas sudah tercapai."""

        now = datetime.now(UTC)
        for key_type, value in ((IDENTITY, identity), (CLIENT_IP, client_ip)):
            if not value:
                continue
            row = self.session.execute(
                select(AuthRateLimit)
                .where(
                    AuthRateLimit.key_hash == _key_hash(key_type, value),
                    AuthRateLimit.key_type == key_type,
                )
                .with_for_update()
            ).scalar_one_or_none()
            if row is None:
                continue
            expires = row.window_started_at + timedelta(seconds=self.settings.login_window_sec)
            if expires <= now:
                continue
            if row.failed_count >= self.settings.login_max_failed_attempts:
                retry_after = max(1, int((expires - now).total_seconds()))
                raise ApiError(
                    429,
                    "RATE_LIMITED",
                    "Terlalu banyak percobaan login. Coba lagi nanti.",
                    headers={"Retry-After": str(retry_after)},
                )

    def record_failure(self, identity: str, client_ip: str | None) -> None:
        """Tambah counter untuk kedua kunci dalam satu transaksi, lalu commit."""

        now = datetime.now(UTC)
        counts: list[int] = []
        for key_type, value in ((IDENTITY, identity), (CLIENT_IP, client_ip)):
            if not value:
                continue
            counts.append(self._increment(key_type, value, now))
        self.session.commit()
        if any(count >= self.settings.login_max_failed_attempts for count in counts):
            retry_after = self._remaining_seconds(client_ip, identity)
            raise ApiError(
                429,
                "RATE_LIMITED",
                "Terlalu banyak percobaan login. Coba lagi nanti.",
                headers={"Retry-After": str(retry_after)},
            )

    def clear(self, identity: str, client_ip: str | None) -> None:
        """Hapus counter setelah login berhasil."""

        for key_type, value in ((IDENTITY, identity), (CLIENT_IP, client_ip)):
            if not value:
                continue
            row = self.session.execute(
                select(AuthRateLimit).where(
                    AuthRateLimit.key_hash == _key_hash(key_type, value),
                    AuthRateLimit.key_type == key_type,
                )
            ).scalar_one_or_none()
            if row is not None:
                self.session.delete(row)
        self.session.commit()

    def _increment(self, key_type: str, value: str, now: datetime) -> int:
        key_hash = _key_hash(key_type, value)
        for _ in range(3):
            row = self.session.execute(
                select(AuthRateLimit)
                .where(
                    AuthRateLimit.key_hash == key_hash,
                    AuthRateLimit.key_type == key_type,
                )
                .with_for_update()
            ).scalar_one_or_none()
            if row is None:
                try:
                    with self.session.begin_nested():
                        self.session.add(
                            AuthRateLimit(
                                key_hash=key_hash,
                                key_type=key_type,
                                window_started_at=now,
                                failed_count=1,
                            )
                        )
                    return 1
                except IntegrityError:
                    # Baris dibuat proses lain; ambil lagi pada iterasi berikutnya.
                    continue
            expires = row.window_started_at + timedelta(seconds=self.settings.login_window_sec)
            if expires <= now:
                row.window_started_at = now
                row.failed_count = 1
            else:
                row.failed_count += 1
            return row.failed_count
        raise ApiError(500, "INTERNAL_ERROR", "Terjadi kesalahan internal.")
