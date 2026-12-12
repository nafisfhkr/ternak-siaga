"""Autentikasi dan endpoint portal kelompok ternak (P1)."""
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.errors import ApiError
from app.models import LivestockGroup, Plan
from app.schemas import (
    PeternakConfirmRequest,
    PeternakConfirmResponse,
    PeternakGroupPublic,
    PeternakLoginGroup,
    PeternakLoginRequest,
    PeternakLoginResponse,
    PeternakPlanNotice,
    PeternakStatusResponse,
    PickupAssignment,
    PickupPlanPublic,
)
from app.services.assessment import AssessmentService
from app.services.auth_service import (
    get_current_peternak_group,
    issue_peternak_token,
    verify_password,
)
from app.services.rate_limiter import LoginRateLimiter, resolve_client_ip

DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]
CurrentGroup = Annotated[LivestockGroup, Depends(get_current_peternak_group)]

router = APIRouter(prefix="/api/peternak", tags=["peternak"])


def require_portal(settings: AppSettings) -> None:
    if not settings.enable_peternak_portal:
        raise ApiError(404, "FEATURE_DISABLED", "Portal peternak belum diaktifkan oleh server.")


@router.post("/auth", response_model=PeternakLoginResponse, dependencies=[Depends(require_portal)])
def login(
    body: PeternakLoginRequest,
    request: Request,
    response: Response,
    session: DbSession,
    settings: AppSettings,
) -> PeternakLoginResponse:
    response.headers["Cache-Control"] = "no-store"
    group_code = body.group_code.strip().upper()
    identity = group_code.lower()
    client_ip = resolve_client_ip(request, settings)
    limiter = LoginRateLimiter(session, settings)
    limiter.before_attempt(identity, client_ip)

    group = session.execute(
        select(LivestockGroup).where(
            LivestockGroup.volcano_code == settings.default_volcano_code,
            LivestockGroup.inventory_source_mode == settings.inventory_source_mode,
            func.upper(LivestockGroup.group_code) == group_code,
        )
    ).scalar_one_or_none()
    valid = group is not None and group.pin_hash is not None and verify_password(body.pin, group.pin_hash)
    if not valid or group is None:
        if group is None or group.pin_hash is None:
            verify_password(body.pin, None)
        limiter.record_failure(identity, client_ip)
        raise ApiError(401, "INVALID_PIN", "Kode kelompok atau PIN 6 digit tidak sesuai.")

    limiter.clear(identity, client_ip)
    token, ttl = issue_peternak_token(group, settings)
    return PeternakLoginResponse(
        access_token=token,
        token_type="bearer",
        expires_in_sec=ttl,
        group=PeternakLoginGroup(id=group.id, group_code=group.group_code, name=group.name),
    )


def _staging(group: LivestockGroup) -> dict:
    staging = dict(group.staging or {
        "status": "NONE",
        "staging_revision": group.staging_revision,
        "reported_count": None,
        "reported_is_ready": None,
        "reported_notes": None,
        "reported_ready_at": None,
        "review_note": None,
    })
    staging.setdefault("reported_lat", None)
    staging.setdefault("reported_lng", None)
    return staging


@router.get("/status", response_model=PeternakStatusResponse, dependencies=[Depends(require_portal)])
def status(
    response: Response,
    group: CurrentGroup,
    session: DbSession,
    settings: AppSettings,
) -> PeternakStatusResponse:
    response.headers["Cache-Control"] = "no-store"
    _, magma = AssessmentService(session, settings)._snapshot()
    group_payload = PeternakGroupPublic(
        id=group.id,
        group_code=group.group_code,
        name=group.name,
        species=group.species,
        verified_count=group.verified_count,
        is_ready=group.is_ready,
        priority=group.priority,
        staging=_staging(group),
    )

    scope = (settings.default_volcano_code, settings.plan_mode)
    plans = session.scalars(
        select(Plan)
        .where(Plan.volcano_code == scope[0], Plan.plan_mode == scope[1])
        .order_by(desc(Plan.approved_at), desc(Plan.id))
    ).all()
    approved = next((row for row in plans if row.status == "APPROVED"), None)
    pickup_plan = None
    plan_notice = None
    if approved is not None:
        from app.routers.plans import _plan_status

        effective_status, _ = _plan_status(session, approved, settings)
        if effective_status == "APPROVED":
            result = approved.immutable_output["solver_result"]
            allocations = [
                row for row in result["allocations"] if row["group_id"] == group.id
            ]
            unallocated = next(
                (row for row in result["unallocated"] if row["group_id"] == group.id),
                None,
            )
            allocated_count = sum(row["count"] for row in allocations)
            unallocated_count = unallocated["unallocated_count"] if unallocated else 0
            notice = (
                "SIMULASI — alokasi agregat, bukan jadwal perjalanan atau perintah evakuasi."
                if settings.plan_mode == "SIMULATION"
                else "Alokasi ini bukan jadwal perjalanan atau jaminan rute aman."
            )
            pickup_plan = PickupPlanPublic(
                plan_id=approved.id,
                plan_status="APPROVED",
                approved_at=approved.approved_at,
                allocated_count=allocated_count,
                unallocated_count=unallocated_count,
                assignments=[
                    PickupAssignment(
                        vehicle_label=row["vehicle_label"],
                        shelter_name=row["shelter_name"],
                        count=row["count"],
                    )
                    for row in allocations
                ],
                notice=notice,
                plan_mode=settings.plan_mode,
            )
        else:
            plan_notice = PeternakPlanNotice(
                code="PLAN_STALE",
                message="Rencana sedang ditinjau ulang petugas. Jangan gunakan alokasi lama.",
            )
    elif any(row.status == "STALE" for row in plans):
        plan_notice = PeternakPlanNotice(
            code="PLAN_STALE",
            message="Rencana sedang ditinjau ulang petugas. Jangan gunakan alokasi lama.",
        )
    else:
        plan_notice = PeternakPlanNotice(
            code="NO_ACTIVE_PLAN",
            message="Belum ada rencana alokasi yang disetujui.",
        )

    return PeternakStatusResponse(
        group=group_payload,
        pickup_plan=pickup_plan,
        plan_notice=None if pickup_plan is not None else plan_notice,
        magma_summary=magma,
        plan_mode=settings.plan_mode,
    )


@router.post("/confirm", response_model=PeternakConfirmResponse, dependencies=[Depends(require_portal)])
def confirm(
    body: PeternakConfirmRequest,
    response: Response,
    group: CurrentGroup,
    session: DbSession,
) -> PeternakConfirmResponse:
    response.headers["Cache-Control"] = "no-store"
    item = session.scalar(
        select(LivestockGroup)
        .where(LivestockGroup.id == group.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if item is None or item.auth_version != group.auth_version:
        raise ApiError(401, "UNAUTHORIZED", "Sesi peternak telah dicabut atau tidak valid.")
    now = datetime.now(UTC)
    item.staging_revision += 1
    item.staging = {
        "status": "PENDING_REVIEW",
        "staging_revision": item.staging_revision,
        "reported_count": body.reported_count,
        "reported_is_ready": body.reported_is_ready,
        "reported_notes": body.reported_notes,
        "reported_lat": body.reported_lat,
        "reported_lng": body.reported_lng,
        "reported_ready_at": now.isoformat(),
        "review_note": None,
    }
    session.commit()
    return PeternakConfirmResponse(
        group_id=item.id,
        staging=_staging(item),
        message="Laporan diterima dan menunggu verifikasi petugas.",
    )
