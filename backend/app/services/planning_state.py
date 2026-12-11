"""Transactional state boundary shared by inventory, MAGMA, and plans."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Plan, PlanningAssessment, PlanningState


@dataclass(frozen=True)
class SnapshotChange:
    volcano_code: str
    plan_mode: str
    snapshot_id: int
    content_hash: str
    material: bool


@dataclass(frozen=True)
class LocationEvidenceChange:
    volcano_code: str
    plan_mode: str
    entity_type: str
    entity_id: int
    material: bool
    evidence_ref: str | None


@dataclass(frozen=True)
class PlanningSnapshot:
    volcano_code: str
    plan_mode: str
    snapshot_content_hash: str | None
    inventory_revision: int
    assessment_revision: int
    current_assessment_id: int | None


@dataclass(frozen=True)
class PlanningChangeResult:
    changed: bool
    invalidated_plan_ids: list[int]


def _advisory_lock(session: Session, volcano_code: str, plan_mode: str) -> None:
    """Serialize state creation/mutation even before a scope row exists."""
    key = int.from_bytes(
        hashlib.sha256(f"{volcano_code}:{plan_mode}".encode()).digest()[:8],
        byteorder="big",
        signed=True,
    )
    session.execute(select(func.pg_advisory_xact_lock(key)))


def get_state(
    session: Session,
    volcano_code: str,
    plan_mode: str,
    *,
    lock: bool = False,
    create: bool = False,
) -> PlanningState | None:
    if lock or create:
        _advisory_lock(session, volcano_code, plan_mode)
    stmt = select(PlanningState).where(
        PlanningState.volcano_code == volcano_code,
        PlanningState.plan_mode == plan_mode,
    )
    if lock:
        stmt = stmt.with_for_update()
    state = session.scalar(stmt)
    if state is None and create:
        state = PlanningState(volcano_code=volcano_code, plan_mode=plan_mode)
        session.add(state)
        session.flush()
    return state


def invalidate_scope(
    session: Session,
    volcano_code: str,
    plan_mode: str,
    reason: str,
) -> list[int]:
    invalidated: list[int] = []
    assessments = session.scalars(
        select(PlanningAssessment).where(
            PlanningAssessment.volcano_code == volcano_code,
            PlanningAssessment.plan_mode == plan_mode,
            PlanningAssessment.status == "VERIFIED",
        )
    ).all()
    for assessment in assessments:
        assessment.status = "STALE"
        assessment.stale_reasons = list(dict.fromkeys([*(assessment.stale_reasons or []), reason]))

    plans = session.scalars(
        select(Plan).where(
            Plan.volcano_code == volcano_code,
            Plan.plan_mode == plan_mode,
            Plan.status.in_(("DRAFT", "APPROVED")),
        )
    ).all()
    for plan in plans:
        plan.status = "STALE"
        plan.stale_reasons = list(dict.fromkeys([*(plan.stale_reasons or []), reason]))
        invalidated.append(plan.id)
    return invalidated


def apply_inventory_change(
    session: Session,
    volcano_code: str,
    plan_mode: str,
    *,
    reason: str = "INVENTORY_UPDATED",
) -> list[int]:
    state = get_state(session, volcano_code, plan_mode, lock=True, create=True)
    assert state is not None
    state.inventory_revision += 1
    state.assessment_revision += 1
    return invalidate_scope(session, volcano_code, plan_mode, reason)


class PlanningStateBoundary:
    """Concrete SQLAlchemy boundary; caller owns the enclosing transaction."""

    def __init__(self, session: Session):
        self.session = session

    def read_locked(self, volcano_code: str, plan_mode: str) -> PlanningSnapshot:
        state = get_state(self.session, volcano_code, plan_mode, lock=True, create=True)
        assert state is not None
        return PlanningSnapshot(
            volcano_code=volcano_code,
            plan_mode=plan_mode,
            snapshot_content_hash=state.snapshot_content_hash,
            inventory_revision=state.inventory_revision,
            assessment_revision=state.assessment_revision,
            current_assessment_id=state.current_assessment_id,
        )

    def apply_changes(
        self,
        snapshot: SnapshotChange | None,
        location: LocationEvidenceChange | None,
    ) -> PlanningChangeResult:
        if snapshot is None and location is None:
            return PlanningChangeResult(False, [])
        if snapshot is not None:
            if not snapshot.material:
                return PlanningChangeResult(False, [])
            state = get_state(
                self.session,
                snapshot.volcano_code,
                snapshot.plan_mode,
                lock=True,
                create=True,
            )
            assert state is not None
            if state.snapshot_content_hash == snapshot.content_hash:
                state.current_snapshot_id = snapshot.snapshot_id
                return PlanningChangeResult(False, [])
            state.current_snapshot_id = snapshot.snapshot_id
            state.snapshot_content_hash = snapshot.content_hash
            state.assessment_revision += 1
            invalidated = invalidate_scope(
                self.session,
                snapshot.volcano_code,
                snapshot.plan_mode,
                "MAGMA_CONTENT_CHANGED",
            )
            return PlanningChangeResult(True, invalidated)
        if location is not None and location.material:
            state = get_state(
                self.session,
                location.volcano_code,
                location.plan_mode,
                lock=True,
                create=True,
            )
            assert state is not None
            state.inventory_revision += 1
            state.assessment_revision += 1
            invalidated = invalidate_scope(
                self.session,
                location.volcano_code,
                location.plan_mode,
                "LOCATION_EVIDENCE_CHANGED",
            )
            return PlanningChangeResult(True, invalidated)
        return PlanningChangeResult(False, [])

    def validate_before_persist(self, snapshot: PlanningSnapshot) -> bool:
        state = self.session.scalar(
            select(PlanningState)
            .where(
                PlanningState.volcano_code == snapshot.volcano_code,
                PlanningState.plan_mode == snapshot.plan_mode,
            )
            .with_for_update()
        )
        return bool(
            state
            and state.snapshot_content_hash == snapshot.snapshot_content_hash
            and state.inventory_revision == snapshot.inventory_revision
            and state.assessment_revision == snapshot.assessment_revision
            and state.current_assessment_id == snapshot.current_assessment_id
        )


__all__ = [
    "LocationEvidenceChange",
    "PlanningChangeResult",
    "PlanningSnapshot",
    "PlanningStateBoundary",
    "SnapshotChange",
    "apply_inventory_change",
    "get_state",
    "invalidate_scope",
]
