"""Location Awareness internal refresh endpoint."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.models import User
from app.services.auth_service import get_current_staff_user
from app.services.location_awareness import LocationAwarenessService


class LocationEntityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entity_type: Literal["GROUP", "SHELTER"]
    entity_id: StrictInt = Field(gt=0)


class LocationRefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entities: list[LocationEntityRequest] = Field(min_length=1, max_length=10)


router = APIRouter(prefix="/api/magma", tags=["magma"])
DbSession = Annotated[Session, Depends(get_db)]
CurrentStaff = Annotated[User, Depends(get_current_staff_user)]
AppSettings = Annotated[Settings, Depends(get_settings)]


@router.post("/location-assessments/refresh")
def refresh_location(_: CurrentStaff, body: LocationRefreshRequest, session: DbSession, settings: AppSettings):
    return LocationAwarenessService(session, settings).refresh([item.model_dump() for item in body.entities])
