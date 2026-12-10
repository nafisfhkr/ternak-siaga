"""Staff authentication routes (owner: Backend Core / Nafis)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.errors import ApiError
from app.models import User
from app.schemas import LoginRequest, LoginResponse, StaffUser
from app.services.auth_service import (
    get_current_staff_user,
    issue_staff_token,
    verify_password,
)
from app.services.rate_limiter import LoginRateLimiter, resolve_client_ip

DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]
CurrentStaff = Annotated[User, Depends(get_current_staff_user)]

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    session: DbSession,
    settings: AppSettings,
) -> LoginResponse:
    response.headers["Cache-Control"] = "no-store"
    identity = body.username.strip().lower()
    client_ip = resolve_client_ip(request, settings)
    limiter = LoginRateLimiter(session, settings)
    limiter.before_attempt(identity, client_ip)

    user = session.execute(select(User).where(User.username == identity)).scalar_one_or_none()
    valid = user is not None and user.active and verify_password(body.password, user.password_hash)
    if not valid or user is None:
        # Counter selalu di-commit, termasuk saat akun tidak ditemukan, untuk
        # mencegah account enumeration melalui perbedaan perilaku.
        limiter.record_failure(identity, client_ip)
        raise ApiError(401, "INVALID_CREDENTIALS", "Username atau password tidak valid.")

    limiter.clear(identity, client_ip)
    token, ttl = issue_staff_token(user, settings)
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        expires_in_sec=ttl,
        user=StaffUser(id=user.id, username=user.username, role=user.role),
    )


@router.get("/me", response_model=StaffUser)
def me(response: Response, user: CurrentStaff) -> StaffUser:
    response.headers["Cache-Control"] = "no-store"
    return StaffUser(id=user.id, username=user.username, role=user.role)
