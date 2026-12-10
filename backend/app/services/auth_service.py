"""Autentikasi staff: Argon2 password hashing, JWT internal, dan dependency otorisasi.

Token internal aplikasi BUKAN token MAGMA. Tidak ada secret yang dikembalikan ke klien.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.errors import ApiError
from app.models import User

_PASSWORD_HASH = PasswordHash.recommended()
_DUMMY_HASH = _PASSWORD_HASH.hash("timing-equalizer-not-a-real-password")
_ALGORITHM = "HS256"
STAFF_ROLES = frozenset({"operator", "coordinator"})
_bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]


def hash_password(password: str) -> str:
    return _PASSWORD_HASH.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    """Selalu menjalankan verifikasi agar akun tidak dapat dibedakan dari timing."""

    target = password_hash or _DUMMY_HASH
    return _PASSWORD_HASH.verify(password, target)


def _require_secret(settings: Settings) -> str:
    if not settings.jwt_secret:
        raise ApiError(
            500,
            "INTERNAL_ERROR",
            "Autentikasi tidak tersedia karena kunci penandatanganan belum dikonfigurasi.",
        )
    return settings.jwt_secret


def _scope(settings: Settings) -> str:
    return f"{settings.default_volcano_code}:{settings.plan_mode}"


def issue_staff_token(user: User, settings: Settings) -> tuple[str, int]:
    secret = _require_secret(settings)
    now = datetime.now(UTC)
    ttl = settings.staff_token_ttl_sec
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "username": user.username,
        "scope": _scope(settings),
        "iat": now,
        "exp": now + timedelta(seconds=ttl),
    }
    return jwt.encode(payload, secret, algorithm=_ALGORITHM), ttl


def decode_staff_token(token: str, settings: Settings) -> dict:
    secret = _require_secret(settings)
    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=[_ALGORITHM],
            options={"require": ["exp", "sub", "role"]},
        )
    except jwt.InvalidTokenError as exc:
        raise ApiError(401, "UNAUTHORIZED", "Token tidak valid atau telah kedaluwarsa.") from exc
    if payload.get("scope") != _scope(settings):
        raise ApiError(401, "UNAUTHORIZED", "Token tidak berada dalam scope yang benar.")
    if payload.get("role") not in STAFF_ROLES:
        raise ApiError(403, "FORBIDDEN_ROLE", "Role tidak berwenang.")
    try:
        int(payload["sub"])
    except (TypeError, ValueError) as exc:
        raise ApiError(401, "UNAUTHORIZED", "Token tidak valid.") from exc
    return payload


def get_current_staff_user(
    credentials: Credentials,
    session: DbSession,
    settings: AppSettings,
) -> User:
    if credentials is None or not credentials.credentials:
        raise ApiError(401, "UNAUTHORIZED", "Autentikasi diperlukan.")
    payload = decode_staff_token(credentials.credentials, settings)
    user = session.execute(select(User).where(User.id == int(payload["sub"]))).scalar_one_or_none()
    if user is None or not user.active:
        raise ApiError(401, "UNAUTHORIZED", "Akun tidak aktif atau tidak ditemukan.")
    if user.role != payload.get("role") or user.role not in STAFF_ROLES:
        raise ApiError(403, "FORBIDDEN_ROLE", "Role tidak berwenang.")
    return user


def require_coordinator(user: Annotated[User, Depends(get_current_staff_user)]) -> User:
    if user.role != "coordinator":
        raise ApiError(403, "FORBIDDEN_ROLE", "Hanya koordinator yang dapat melakukan tindakan ini.")
    return user
