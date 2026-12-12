"""Assessment, solver, and approval endpoints for the active pilot scope."""

from __future__ import annotations

from datetime import UTC, datetime
from threading import Lock
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.errors import ApiError
from app.models import Plan as PlanRow
from app.models import PlanningAssessment as AssessmentRow
from app.models import User
from app.schemas import ConfirmAssessmentRequest, EvaluateResponse, SolveRequest
from app.services.assessment import AssessmentService
from app.services.auth_service import get_current_staff_user
from app.services.contracts import (
    ExclusionRule,
    Fingerprint,
    PlanMode,
    PlanStatus,
    ReviewDecision,
    SolverGroup,
    SolverInput,
    SolverResult,
    SolverShelter,
    SolverVehicle,
    SourceModes,
)
from app.services.contracts import (
    Plan as PlanDTO,
)
from app.services.planning_state import PlanningStateBoundary, get_state
from app.services.solver import (
    SolverError,
    compute_plan_diff,
    solve_allocation,
)

router = APIRouter(prefix="/api/plans", tags=["plans"])
DbSession = Annotated[Session, Depends(get_db)]
CurrentStaff = Annotated[User, Depends(get_current_staff_user)]
AppSettings = Annotated[Settings, Depends(get_settings)]
_solver_lock = Lock()


def _scope(settings: Settings) -> tuple[str, str]:
    return settings.default_volcano_code, settings.plan_mode


def _assessment_expired(row: AssessmentRow | None) -> bool:
    return row is None or row.status != "VERIFIED" or row.valid_until <= datetime.now(UTC)


def _plan_status(session: Session, row: PlanRow, settings: Settings) -> tuple[str, list[str]]:
    reasons = list(row.stale_reasons or [])
    if row.status in ("STALE", "SUPERSEDED"):
        return row.status, reasons
    volcano, plan_mode = _scope(settings)
    state = get_state(session, volcano, plan_mode)
    assessment = session.get(AssessmentRow, row.assessment_id)
    if state is None:
        reasons.append("PLANNING_STATE_UNAVAILABLE")
    elif (
        state.current_assessment_id != row.assessment_id
        or state.inventory_revision != row.fingerprint.get("inventory_revision")
        or state.assessment_revision != row.fingerprint.get("assessment_revision")
        or state.snapshot_content_hash != row.fingerprint.get("snapshot_content_hash")
    ):
        reasons.append("REVISION_CONFLICT")
    if _assessment_expired(assessment):
        reasons.append("ASSESSMENT_EXPIRED")
    _, snapshot = AssessmentService(session, settings)._snapshot()
    if snapshot is None or snapshot.source.freshness != "FRESH":
        reasons.append("MAGMA_STALE")
    return ("STALE", list(dict.fromkeys(reasons))) if reasons else (row.status, [])


def _plan_payload(session: Session, row: PlanRow, settings: Settings) -> dict:
    status_value, stale_reasons = _plan_status(session, row, settings)
    immutable_input = row.immutable_input
    output = row.immutable_output
    SolverInput.model_validate(immutable_input["solver_input"])
    result = SolverResult.model_validate(output["solver_result"])
    source_modes = SourceModes.model_validate(immutable_input["source_modes"])
    diff = output.get("diff_vs_parent")
    directive = next(
        (d for d in immutable_input["decisions"] if d.get("item_key") == "DIRECTIVE"),
        None,
    )
    return PlanDTO(
        id=row.id,
        parent_plan_id=row.parent_plan_id,
        snapshot_id=row.snapshot_id,
        assessment_id=row.assessment_id,
        volcano_code=row.volcano_code,
        fingerprint=Fingerprint.model_validate(row.fingerprint),
        source_modes=source_modes,
        status=PlanStatus(status_value),
        stale_reasons=stale_reasons,
        directive_confirmed=directive is not None and directive.get("action") == "CONFIRM",
        directive_note=immutable_input["directive_note"],
        solver_meta=result.solver_meta,
        summary=result.summary,
        allocations=result.allocations,
        unallocated=result.unallocated,
        diff_vs_parent=diff,
        created_by=row.created_by,
        created_at=row.created_at,
        approved_by=row.approved_by,
        approved_at=row.approved_at,
    ).model_dump(mode="json")


def _solver_input(assessment: AssessmentRow) -> SolverInput:
    data = assessment.immutable_input
    decisions = {item["item_key"]: ReviewDecision.model_validate(item) for item in assessment.decisions}
    inventory = data["inventory"]
    groups = [
        _group_from_snapshot(item, decisions[f"GROUP:{item['id']}"])
        for item in inventory["groups"]
    ]
    vehicles = [
        _vehicle_from_snapshot(item, decisions[f"VEHICLE:{item['id']}"])
        for item in inventory["vehicles"]
    ]
    shelters = [
        _shelter_from_snapshot(item, decisions[f"SHELTER:{item['id']}"])
        for item in inventory["shelters"]
    ]
    return SolverInput(
        snapshot_id=assessment.snapshot_id,
        assessment_id=assessment.id,
        fingerprint=Fingerprint.model_validate(assessment.fingerprint),
        groups=groups,
        vehicles=vehicles,
        shelters=shelters,
        exclusions=[ExclusionRule.model_validate(item) for item in inventory["exclusions"]],
    )


def _group_from_snapshot(item: dict, decision: ReviewDecision) -> SolverGroup:
    return SolverGroup(
        id=item["id"],
        name=item["name"],
        verified_count=item["verified_count"],
        is_ready=item["is_ready"],
        is_eligible=decision.action == "INCLUDE",
        priority=decision.priority if decision.action == "INCLUDE" else None,
    )


def _vehicle_from_snapshot(item: dict, decision: ReviewDecision) -> SolverVehicle:
    return SolverVehicle(
        id=item["id"],
        label=item["label"],
        capacity_per_trip=item["capacity_per_trip"],
        remaining_permitted_trips=item["remaining_permitted_trips"],
        is_available=item["is_available"],
        is_eligible=decision.action == "INCLUDE",
        compatible_species=item["compatible_species"],
    )


def _shelter_from_snapshot(item: dict, decision: ReviewDecision) -> SolverShelter:
    return SolverShelter(
        id=item["id"],
        name=item["name"],
        remaining_capacity=item["remaining_capacity"],
        is_verified=item["is_verified"],
        is_eligible=decision.action == "INCLUDE",
        compatible_species=item["compatible_species"],
    )


def _assessment_detail(
    session: Session,
    row: AssessmentRow,
    settings: Settings,
) -> dict:
    service = AssessmentService(session, settings)
    base = service.assessment_payload(row)
    state = get_state(session, row.volcano_code, row.plan_mode)
    stale_reasons = list(row.stale_reasons or [])
    current = bool(
        row.status == "VERIFIED"
        and row.valid_until > datetime.now(UTC)
        and state is not None
        and state.current_assessment_id == row.id
        and state.inventory_revision == row.fingerprint.get("inventory_revision")
        and state.assessment_revision == row.fingerprint.get("assessment_revision")
        and state.snapshot_content_hash == row.fingerprint.get("snapshot_content_hash")
    )
    if not current:
        stale_reasons.append("ASSESSMENT_STALE")
        base["status"] = "STALE"
    base["decisions"] = row.decisions
    base["snapshot"] = row.immutable_input["snapshot"]
    base["stale_reasons"] = list(dict.fromkeys(stale_reasons))
    return base


@router.get("/evaluate", response_model=EvaluateResponse)
def evaluate(session: DbSession, settings: AppSettings, _: CurrentStaff):
    return AssessmentService(session, settings).evaluate()


@router.post("/assessments/confirm")
def confirm_assessment(
    body: ConfirmAssessmentRequest,
    response: Response,
    session: DbSession,
    settings: AppSettings,
    user: CurrentStaff,
):
    payload, code = AssessmentService(session, settings).confirm(body, user.id)
    response.status_code = code
    return payload


@router.get("/assessments/{assessment_id}")
def get_assessment(assessment_id: int, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, plan_mode = _scope(settings)
    row = session.scalar(select(AssessmentRow).where(
        AssessmentRow.id == assessment_id,
        AssessmentRow.volcano_code == volcano,
        AssessmentRow.plan_mode == plan_mode,
    ))
    if row is None:
        raise ApiError(404, "NOT_FOUND", "Assessment tidak ditemukan.")
    return _assessment_detail(session, row, settings)


@router.post("/solve", status_code=status.HTTP_201_CREATED)
def solve(
    body: SolveRequest,
    session: DbSession,
    settings: AppSettings,
    user: CurrentStaff,
):
    if not _solver_lock.acquire(blocking=False):
        raise ApiError(429, "SOLVER_BUSY", "Solver sedang menghitung rencana lain.")
    try:
        volcano, plan_mode = _scope(settings)
        state_snapshot = PlanningStateBoundary(session).read_locked(volcano, plan_mode)
        assessment = session.scalar(select(AssessmentRow).where(
            AssessmentRow.id == body.assessment_id,
            AssessmentRow.volcano_code == volcano,
            AssessmentRow.plan_mode == plan_mode,
        ))
        if assessment is None:
            raise ApiError(404, "NOT_FOUND", "Assessment tidak ditemukan.")
        if (
            assessment.status != "VERIFIED"
            or assessment.valid_until <= datetime.now(UTC)
            or state_snapshot.current_assessment_id != assessment.id
            or assessment.fingerprint.get("snapshot_content_hash") != state_snapshot.snapshot_content_hash
            or assessment.fingerprint.get("inventory_revision") != state_snapshot.inventory_revision
            or assessment.fingerprint.get("assessment_revision") != state_snapshot.assessment_revision
        ):
            raise ApiError(409, "ASSESSMENT_STALE", "Assessment tidak lagi berlaku; evaluasi ulang dan konfirmasi kembali.")
        preview = AssessmentService(session, settings).evaluate()
        if not preview["can_confirm"]:
            raise ApiError(409, "MAGMA_STALE", "Bukti MAGMA tidak lagi fresh.")
        solver_input = _solver_input(assessment)
        parent = None
        if body.parent_plan_id is not None:
            parent = session.scalar(select(PlanRow).where(
                PlanRow.id == body.parent_plan_id,
                PlanRow.volcano_code == volcano,
                PlanRow.plan_mode == plan_mode,
            ))
            if parent is None:
                raise ApiError(404, "NOT_FOUND", "Rencana induk tidak ditemukan pada scope aktif.")
        parent_data = parent.immutable_input if parent else None
        parent_output = parent.immutable_output if parent else None
        parent_assessment = session.get(AssessmentRow, parent.assessment_id) if parent else None
        parent_decisions = [ReviewDecision.model_validate(item) for item in parent_assessment.decisions] if parent_assessment else None
        session.commit()

        try:
            result = solve_allocation(solver_input, plan_mode=PlanMode(plan_mode))
        except SolverError as exc:
            raise ApiError(422, "SOLVER_FAILED", str(exc)) from exc

        diff = None
        if parent_data is not None and parent_output is not None:
            diff = compute_plan_diff(
                parent_plan_id=body.parent_plan_id,
                prev_input=SolverInput.model_validate(parent_data["solver_input"]),
                prev_result=SolverResult.model_validate(parent_output["solver_result"]),
                next_input=solver_input,
                next_result=result,
                prev_decisions=parent_decisions,
                next_decisions=[ReviewDecision.model_validate(item) for item in assessment.decisions],
            ).model_dump(mode="json")

        latest = get_state(session, volcano, plan_mode, lock=True)
        current = bool(
            latest
            and latest.current_assessment_id == assessment.id
            and latest.snapshot_content_hash == state_snapshot.snapshot_content_hash
            and latest.inventory_revision == state_snapshot.inventory_revision
            and latest.assessment_revision == state_snapshot.assessment_revision
        )
        status_value = "DRAFT" if current else "STALE"
        stale_reasons = [] if current else ["REVISION_CONFLICT"]
        immutable_input = {
            "solver_input": solver_input.model_dump(mode="json"),
            "source_modes": assessment.immutable_input["source_modes"],
            "decisions": assessment.decisions,
            "directive_note": assessment.immutable_input["directive_note"],
        }
        row = PlanRow(
            volcano_code=volcano,
            plan_mode=plan_mode,
            snapshot_id=assessment.snapshot_id,
            assessment_id=assessment.id,
            parent_plan_id=body.parent_plan_id,
            fingerprint=assessment.fingerprint,
            immutable_input=immutable_input,
            immutable_output={"solver_result": result.model_dump(mode="json"), "diff_vs_parent": diff},
            status=status_value,
            stale_reasons=stale_reasons,
            created_by=user.id,
        )
        session.add(row)
        session.commit()
        session.refresh(row)
        return _plan_payload(session, row, settings)
    finally:
        _solver_lock.release()


@router.get("")
def list_plans(
    session: DbSession,
    settings: AppSettings,
    _: CurrentStaff,
    limit: int = Query(100, ge=1, le=100),
    offset: int = Query(0, ge=0),
    status_filter: Annotated[PlanStatus | None, Query(alias="status")] = None,
):
    volcano, plan_mode = _scope(settings)
    rows = session.scalars(
        select(PlanRow)
        .where(PlanRow.volcano_code == volcano, PlanRow.plan_mode == plan_mode)
        .order_by(desc(PlanRow.created_at), desc(PlanRow.id))
    ).all()
    items = [_plan_payload(session, row, settings) for row in rows]
    if status_filter is not None:
        items = [item for item in items if item["status"] == status_filter.value]
    total = len(items)
    return {"items": items[offset : offset + limit], "total": total}


@router.get("/{plan_id}")
def get_plan(plan_id: int, session: DbSession, settings: AppSettings, _: CurrentStaff):
    volcano, plan_mode = _scope(settings)
    row = session.scalar(select(PlanRow).where(
        PlanRow.id == plan_id,
        PlanRow.volcano_code == volcano,
        PlanRow.plan_mode == plan_mode,
    ))
    if row is None:
        raise ApiError(404, "NOT_FOUND", "Rencana tidak ditemukan.")
    return _plan_payload(session, row, settings)


@router.post("/{plan_id}/approve")
def approve_plan(
    plan_id: int,
    session: DbSession,
    settings: AppSettings,
    user: CurrentStaff,
):
    if user.role != "coordinator":
        raise ApiError(403, "FORBIDDEN_ROLE", "Hanya koordinator yang dapat menyetujui rencana.")
    volcano, plan_mode = _scope(settings)
    state = get_state(session, volcano, plan_mode, lock=True)
    row = session.scalar(select(PlanRow).where(
        PlanRow.id == plan_id,
        PlanRow.volcano_code == volcano,
        PlanRow.plan_mode == plan_mode,
    ).with_for_update())
    if row is None:
        raise ApiError(404, "NOT_FOUND", "Rencana tidak ditemukan.")
    effective, stale_reasons = _plan_status(session, row, settings)
    if effective == "APPROVED" and row.status == "APPROVED":
        return {
            "id": row.id,
            "status": "APPROVED",
            "plan_mode": plan_mode,
            "superseded_plan_id": None,
            "approved_by": row.approved_by,
            "approved_at": row.approved_at,
        }
    if effective != "DRAFT" or state is None or state.current_assessment_id != row.assessment_id:
        if effective == "DRAFT":
            row.status = "STALE"
            row.stale_reasons = list(dict.fromkeys([*stale_reasons, "ASSESSMENT_STALE"]))
            session.commit()
        raise ApiError(409, "PLAN_STALE", "Rencana sudah berubah atau tidak lagi berlaku.")
    assessment = session.get(AssessmentRow, row.assessment_id)
    if _assessment_expired(assessment):
        row.status = "STALE"
        row.stale_reasons = list(dict.fromkeys([*(row.stale_reasons or []), "ASSESSMENT_EXPIRED"]))
        session.commit()
        raise ApiError(409, "ASSESSMENT_STALE", "Assessment rencana telah kedaluwarsa.")

    approved = session.scalars(select(PlanRow).where(
        PlanRow.volcano_code == volcano,
        PlanRow.plan_mode == plan_mode,
        PlanRow.status == "APPROVED",
        PlanRow.id != row.id,
    ).with_for_update()).all()
    superseded_plan_id = None
    for previous in approved:
        previous.status = "SUPERSEDED"
        superseded_plan_id = previous.id
    if row.parent_plan_id is not None:
        parent = session.get(PlanRow, row.parent_plan_id)
        if parent and parent.status == "STALE":
            parent.status = "SUPERSEDED"
    row.status = "APPROVED"
    row.approved_by = user.id
    row.approved_at = datetime.now(UTC)
    session.commit()
    return {
        "id": row.id,
        "status": "APPROVED",
        "plan_mode": plan_mode,
        "superseded_plan_id": superseded_plan_id,
        "approved_by": user.id,
        "approved_at": row.approved_at,
    }
