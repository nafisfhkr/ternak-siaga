"""Inventory CRUD routes for the active volcano/mode scope."""

from datetime import UTC, datetime
from typing import Annotated, TypeVar

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.errors import ApiError
from app.models import ExclusionRule, LivestockGroup, Shelter, Vehicle
from app.schemas import (
    AcceptStagingRequest,
    ExclusionCreate,
    GroupCreate,
    GroupPatch,
    RejectStagingRequest,
    ShelterCreate,
    ShelterPatch,
    VehicleCreate,
    VehiclePatch,
)
from app.services.auth_service import get_current_staff_user, hash_password
from app.services.planning_state import apply_inventory_change

router = APIRouter(tags=["inventory"])
DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]
CurrentStaff = Annotated[object, Depends(get_current_staff_user)]
ModelT = TypeVar("ModelT")


def _scope(settings: Settings) -> tuple[str, str]:
    return settings.default_volcano_code, settings.inventory_source_mode


def _touch_planning(session: Session, settings: Settings) -> None:
    apply_inventory_change(
        session,
        settings.default_volcano_code,
        settings.plan_mode,
    )


def _page(session: Session, model: type[ModelT], stmt, limit: int, offset: int, serializer):
    items = session.scalars(stmt.limit(limit).offset(offset)).all()
    total = session.scalar(select(func.count()).select_from(model).where(stmt.whereclause)) or 0
    return {"items": [serializer(item) for item in items], "total": total}


def _updated(value: datetime, expected: datetime) -> None:
    if value != expected:
        raise ApiError(409, "REVISION_CONFLICT", "Data inventaris sudah berubah.")


def _group(item: LivestockGroup) -> dict:
    staging = dict(item.staging) if item.staging else None
    if staging is not None:
        staging.setdefault("reported_lat", None)
        staging.setdefault("reported_lng", None)
    return {
        "id": item.id, "group_code": item.group_code, "name": item.name,
        "species": item.species, "lat": item.lat, "lng": item.lng,
        "verified_count": item.verified_count, "is_ready": item.is_ready,
        "priority": item.priority, "staging": staging, "updated_at": item.updated_at,
    }


def _vehicle(item: Vehicle) -> dict:
    return {
        "id": item.id, "label": item.label, "compatible_species": item.compatible_species,
        "capacity_per_trip": item.capacity_per_trip,
        "remaining_permitted_trips": item.remaining_permitted_trips,
        "is_available": item.is_available,
        "total_effective_capacity": item.capacity_per_trip * item.remaining_permitted_trips,
        "updated_at": item.updated_at,
    }


def _shelter(item: Shelter) -> dict:
    return {
        "id": item.id, "name": item.name, "compatible_species": item.compatible_species,
        "lat": item.lat, "lng": item.lng, "remaining_capacity": item.remaining_capacity,
        "is_verified": item.is_verified, "updated_at": item.updated_at,
    }


def _exclusion(item: ExclusionRule) -> dict:
    return {
        "id": item.id, "group_id": item.group_id, "vehicle_id": item.vehicle_id,
        "shelter_id": item.shelter_id, "reason": item.reason, "updated_at": item.updated_at,
    }


@router.get("/api/groups")
def list_groups(session: DbSession, settings: AppSettings, _: CurrentStaff, limit: int = Query(100, ge=1, le=100), offset: int = Query(0, ge=0)):
    volcano, mode = _scope(settings)
    stmt = select(LivestockGroup).where(LivestockGroup.volcano_code == volcano, LivestockGroup.inventory_source_mode == mode).order_by(LivestockGroup.id)
    return _page(session, LivestockGroup, stmt, limit, offset, _group)


@router.get("/api/groups/{item_id}")
def get_group(item_id: int, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(LivestockGroup).where(
        LivestockGroup.id == item_id,
        LivestockGroup.volcano_code == volcano,
        LivestockGroup.inventory_source_mode == mode,
    ))
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Kelompok tidak ditemukan.")
    return _group(item)


@router.post("/api/groups", status_code=201)
def create_group(body: GroupCreate, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    group_code, name = body.group_code.strip(), body.name.strip()
    if not group_code or not name:
        raise ApiError(400, "VALIDATION_ERROR", "Kode dan nama kelompok wajib diisi.")
    if settings.enable_peternak_portal and body.pin is None:
        raise ApiError(400, "VALIDATION_ERROR", "PIN enam digit wajib saat portal peternak aktif.")
    item = LivestockGroup(volcano_code=volcano, inventory_source_mode=mode, group_code=group_code, name=name, species=body.species, lat=body.lat, lng=body.lng, verified_count=body.verified_count, is_ready=body.is_ready, priority=body.priority, pin_hash=hash_password(body.pin) if body.pin else None)
    session.add(item)
    session.flush()
    _touch_planning(session, settings)
    session.commit()
    session.refresh(item)
    return _group(item)


@router.patch("/api/groups/{item_id}")
def patch_group(item_id: int, body: GroupPatch, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(LivestockGroup).where(LivestockGroup.id == item_id, LivestockGroup.volcano_code == volcano, LivestockGroup.inventory_source_mode == mode))
    if item is None: raise ApiError(404, "NOT_FOUND", "Kelompok tidak ditemukan.")
    _updated(item.updated_at, body.expected_updated_at)
    material = False
    for field in ("name", "lat", "lng", "verified_count", "is_ready", "priority"):
        value = getattr(body, field)
        if value is not None and getattr(item, field) != value:
            setattr(item, field, value)
            material = material or field != "name"
    if body.pin is not None:
        item.pin_hash = hash_password(body.pin)
        item.auth_version += 1
    session.flush()
    if material:
        _touch_planning(session, settings)
    session.commit(); session.refresh(item)
    return _group(item)


def _staging_target(item_id: int, session: Session, settings: Settings) -> LivestockGroup:
    if not settings.enable_peternak_portal:
        raise ApiError(404, "FEATURE_DISABLED", "Portal peternak belum diaktifkan oleh server.")
    item = session.scalar(
        select(LivestockGroup)
        .where(
            LivestockGroup.id == item_id,
            LivestockGroup.volcano_code == settings.default_volcano_code,
            LivestockGroup.inventory_source_mode == settings.inventory_source_mode,
        )
        .with_for_update()
    )
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Kelompok tidak ditemukan.")
    return item


def _require_p1(settings: AppSettings) -> None:
    if not settings.enable_peternak_portal:
        raise ApiError(404, "FEATURE_DISABLED", "Portal peternak belum diaktifkan oleh server.")


def _pending_staging(item: LivestockGroup, expected_revision: int) -> dict:
    staging = item.staging or {}
    if (
        staging.get("status") != "PENDING_REVIEW"
        or staging.get("staging_revision") != expected_revision
        or staging.get("reported_count") is None
        or staging.get("reported_is_ready") is None
    ):
        raise ApiError(
            409,
            "STAGING_CONFLICT",
            "Laporan sudah berubah atau tidak lagi menunggu verifikasi.",
        )
    return staging


@router.post("/api/groups/{item_id}/accept-staging", dependencies=[Depends(_require_p1)])
def accept_staging(
    item_id: int,
    body: AcceptStagingRequest,
    session: DbSession,
    settings: AppSettings,
    _: CurrentStaff,
):
    item = _staging_target(item_id, session, settings)
    staging = _pending_staging(item, body.expected_staging_revision)
    count = staging["reported_count"]
    ready = staging["reported_is_ready"]
    reported_lat = staging.get("reported_lat")
    reported_lng = staging.get("reported_lng")
    location_changed = (
        reported_lat is not None
        and reported_lng is not None
        and (item.lat != reported_lat or item.lng != reported_lng)
    )
    material = (
        item.verified_count != count
        or item.is_ready != ready
        or location_changed
    )
    if material:
        item.verified_count = count
        item.is_ready = ready
        if location_changed:
            item.lat = reported_lat
            item.lng = reported_lng

    item.staging_revision += 1
    item.staging = {
        **staging,
        "status": "ACCEPTED",
        "staging_revision": item.staging_revision,
        "review_note": body.review_note,
    }
    item.updated_at = datetime.now(UTC)
    session.flush()
    if material:
        _touch_planning(session, settings)
    session.commit()
    session.refresh(item)
    return _group(item)


@router.post("/api/groups/{item_id}/reject-staging", dependencies=[Depends(_require_p1)])
def reject_staging(
    item_id: int,
    body: RejectStagingRequest,
    session: DbSession,
    settings: AppSettings,
    _: CurrentStaff,
):
    item = _staging_target(item_id, session, settings)
    staging = _pending_staging(item, body.expected_staging_revision)
    item.staging_revision += 1
    item.staging = {
        **staging,
        "status": "REJECTED",
        "staging_revision": item.staging_revision,
        "review_note": body.review_note,
    }
    item.updated_at = datetime.now(UTC)
    session.commit()
    session.refresh(item)
    return _group(item)


@router.get("/api/vehicles")
def list_vehicles(session: DbSession, settings: AppSettings, _: CurrentStaff, limit: int = Query(100, ge=1, le=100), offset: int = Query(0, ge=0)):
    volcano, mode = _scope(settings)
    stmt = select(Vehicle).where(Vehicle.volcano_code == volcano, Vehicle.inventory_source_mode == mode).order_by(Vehicle.id)
    return _page(session, Vehicle, stmt, limit, offset, _vehicle)


@router.get("/api/vehicles/{item_id}")
def get_vehicle(item_id: int, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(Vehicle).where(
        Vehicle.id == item_id,
        Vehicle.volcano_code == volcano,
        Vehicle.inventory_source_mode == mode,
    ))
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Kendaraan tidak ditemukan.")
    return _vehicle(item)


@router.post("/api/vehicles", status_code=201)
def create_vehicle(body: VehicleCreate, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = Vehicle(volcano_code=volcano, inventory_source_mode=mode, **body.model_dump())
    session.add(item); session.flush(); _touch_planning(session, settings); session.commit(); session.refresh(item)
    return _vehicle(item)


@router.patch("/api/vehicles/{item_id}")
def patch_vehicle(item_id: int, body: VehiclePatch, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(Vehicle).where(Vehicle.id == item_id, Vehicle.volcano_code == volcano, Vehicle.inventory_source_mode == mode))
    if item is None: raise ApiError(404, "NOT_FOUND", "Kendaraan tidak ditemukan.")
    _updated(item.updated_at, body.expected_updated_at)
    material = False
    for field, value in body.model_dump(exclude={"expected_updated_at"}).items():
        if value is not None and getattr(item, field) != value:
            setattr(item, field, value)
            material = material or field != "label"
    session.flush()
    if material: _touch_planning(session, settings)
    session.commit(); session.refresh(item)
    return _vehicle(item)


@router.get("/api/shelters")
def list_shelters(session: DbSession, settings: AppSettings, _: CurrentStaff, limit: int = Query(100, ge=1, le=100), offset: int = Query(0, ge=0)):
    volcano, mode = _scope(settings)
    stmt = select(Shelter).where(Shelter.volcano_code == volcano, Shelter.inventory_source_mode == mode).order_by(Shelter.id)
    return _page(session, Shelter, stmt, limit, offset, _shelter)


@router.get("/api/shelters/{item_id}")
def get_shelter(item_id: int, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(Shelter).where(
        Shelter.id == item_id,
        Shelter.volcano_code == volcano,
        Shelter.inventory_source_mode == mode,
    ))
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Shelter tidak ditemukan.")
    return _shelter(item)


@router.post("/api/shelters", status_code=201)
def create_shelter(body: ShelterCreate, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = Shelter(volcano_code=volcano, inventory_source_mode=mode, **body.model_dump())
    session.add(item); session.flush(); _touch_planning(session, settings); session.commit(); session.refresh(item)
    return _shelter(item)


@router.patch("/api/shelters/{item_id}")
def patch_shelter(item_id: int, body: ShelterPatch, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(Shelter).where(Shelter.id == item_id, Shelter.volcano_code == volcano, Shelter.inventory_source_mode == mode))
    if item is None: raise ApiError(404, "NOT_FOUND", "Shelter tidak ditemukan.")
    _updated(item.updated_at, body.expected_updated_at)
    material = False
    for field, value in body.model_dump(exclude={"expected_updated_at"}).items():
        if value is not None and getattr(item, field) != value:
            setattr(item, field, value)
            material = material or field != "name"
    session.flush()
    if material: _touch_planning(session, settings)
    session.commit(); session.refresh(item)
    return _shelter(item)


@router.get("/api/exclusions")
def list_exclusions(session: DbSession, settings: AppSettings, _: CurrentStaff, limit: int = Query(100, ge=1, le=100), offset: int = Query(0, ge=0)):
    volcano, mode = _scope(settings)
    stmt = select(ExclusionRule).where(ExclusionRule.volcano_code == volcano, ExclusionRule.inventory_source_mode == mode).order_by(ExclusionRule.id)
    return _page(session, ExclusionRule, stmt, limit, offset, _exclusion)


@router.get("/api/exclusions/{item_id}")
def get_exclusion(item_id: int, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(ExclusionRule).where(
        ExclusionRule.id == item_id,
        ExclusionRule.volcano_code == volcano,
        ExclusionRule.inventory_source_mode == mode,
    ))
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Aturan pengecualian tidak ditemukan.")
    return _exclusion(item)


@router.post("/api/exclusions", status_code=201)
def create_exclusion(body: ExclusionCreate, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    scoped_models = ((LivestockGroup, body.group_id), (Vehicle, body.vehicle_id), (Shelter, body.shelter_id))
    for model, entity_id in scoped_models:
        if entity_id is not None:
            exists = session.scalar(select(model.id).where(
                model.id == entity_id,
                model.volcano_code == volcano,
                model.inventory_source_mode == mode,
            ))
            if exists is None:
                raise ApiError(400, "VALIDATION_ERROR", "Aturan hanya boleh merujuk inventaris pada scope aktif.")
    item = ExclusionRule(volcano_code=volcano, inventory_source_mode=mode, **body.model_dump())
    session.add(item); session.flush(); _touch_planning(session, settings); session.commit(); session.refresh(item)
    return _exclusion(item)


def _delete_item(item, expected_updated_at: datetime, session: Session) -> None:
    if item is None:
        raise ApiError(404, "NOT_FOUND", "Data inventaris tidak ditemukan.")
    _updated(item.updated_at, expected_updated_at)
    session.delete(item)
    session.flush()


@router.delete("/api/groups/{item_id}", status_code=204)
def delete_group(item_id: int, expected_updated_at: datetime, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(LivestockGroup).where(LivestockGroup.id == item_id, LivestockGroup.volcano_code == volcano, LivestockGroup.inventory_source_mode == mode))
    _delete_item(item, expected_updated_at, session)
    _touch_planning(session, settings); session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/api/vehicles/{item_id}", status_code=204)
def delete_vehicle(item_id: int, expected_updated_at: datetime, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(Vehicle).where(Vehicle.id == item_id, Vehicle.volcano_code == volcano, Vehicle.inventory_source_mode == mode))
    _delete_item(item, expected_updated_at, session)
    _touch_planning(session, settings); session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/api/shelters/{item_id}", status_code=204)
def delete_shelter(item_id: int, expected_updated_at: datetime, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(Shelter).where(Shelter.id == item_id, Shelter.volcano_code == volcano, Shelter.inventory_source_mode == mode))
    _delete_item(item, expected_updated_at, session)
    _touch_planning(session, settings); session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/api/exclusions/{item_id}", status_code=204)
def delete_exclusion(item_id: int, expected_updated_at: datetime, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, mode = _scope(settings)
    item = session.scalar(select(ExclusionRule).where(ExclusionRule.id == item_id, ExclusionRule.volcano_code == volcano, ExclusionRule.inventory_source_mode == mode))
    _delete_item(item, expected_updated_at, session)
    _touch_planning(session, settings); session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
