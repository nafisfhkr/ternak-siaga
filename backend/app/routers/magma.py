"""Staff-only cache-backed MAGMA routes (owner: Backend Core / Nafis)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.models import User
from app.services.auth_service import get_current_staff_user
from app.services.magma_adapter import MagmaAdapter
from app.services.planning_state import PlanningStateBoundary

router = APIRouter(prefix="/api/magma", tags=["magma"])
DbSession = Annotated[Session, Depends(get_db)]
CurrentStaff = Annotated[User, Depends(get_current_staff_user)]
AppSettings = Annotated[Settings, Depends(get_settings)]


def _adapter(session: Session, settings: Settings) -> MagmaAdapter:
    return MagmaAdapter(
        session,
        settings,
        planning_boundary=PlanningStateBoundary(session),
    )


@router.get("/volcanoes")
def volcanoes(_: CurrentStaff, session: DbSession, settings: AppSettings):
    return _adapter(session, settings).list_volcanoes()


@router.get("/latest")
def latest(
    _: CurrentStaff,
    session: DbSession,
    settings: AppSettings,
    volcano_code: str | None = Query(default=None, min_length=1, max_length=40),
):
    return _adapter(session, settings).latest(volcano_code)


@router.post("/refresh")
def refresh(
    _: CurrentStaff,
    session: DbSession,
    settings: AppSettings,
    response: Response,
    volcano_code: str | None = Query(default=None, min_length=1, max_length=40),
):
    result = _adapter(session, settings).refresh(volcano_code)
    response.headers["Cache-Control"] = "no-store"
    return result


@router.get("/snapshots")
def snapshots(
    _: CurrentStaff,
    session: DbSession,
    settings: AppSettings,
    volcano_code: str | None = Query(default=None, min_length=1, max_length=40),
    limit: int = Query(default=10, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    return _adapter(session, settings).snapshots(volcano_code, limit, offset)
