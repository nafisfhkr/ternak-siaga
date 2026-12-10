import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.schemas import (
    ConfirmAssessmentRequest,
    ExclusionCreate,
    GroupCreate,
    GroupPatch,
    SolveRequest,
)
from app.services.contracts import (
    Fingerprint,
    LocationEvidence,
    MagmaSnapshot,
    Plan,
    PlanningAssessment,
    SolverResult,
)

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


def fixture(name: str):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def valid_group() -> dict:
    return {"group_code": "A", "name": "A", "lat": -7.5, "lng": 110.4, "verified_count": 1, "is_ready": True, "priority": 2}


def test_unknown_request_field_rejected() -> None:
    with pytest.raises(ValidationError):
        SolveRequest.model_validate({"assessment_id": 1, "priority": 3})
    with pytest.raises(ValidationError):
        ConfirmAssessmentRequest.model_validate(
            {
                "snapshot_id": 1,
                "expected_fingerprint": {"snapshot_content_hash": "h", "inventory_revision": 0, "assessment_revision": 0},
                "directive_confirmed": True,
                "directive_note": "SIMULASI",
                "decisions": [],
                "reuse_decision_refs": [],
                "role": "coordinator",
            }
        )


def test_exclusion_requires_dimension_and_positive_ids() -> None:
    with pytest.raises(ValidationError):
        ExclusionCreate(group_id=None, vehicle_id=None, shelter_id=None, reason="test")
    with pytest.raises(ValidationError):
        ExclusionCreate(group_id=0, vehicle_id=None, shelter_id=None, reason="test")


def test_group_bounds_and_bool_as_integer_rejected() -> None:
    base = valid_group()
    GroupCreate.model_validate(base)
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "verified_count": True})
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "verified_count": -1})
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "lat": -91})
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "lng": 181})
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "priority": 4})
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "is_ready": 1})


def test_positive_id_validation_on_solve_and_exclusion() -> None:
    with pytest.raises(ValidationError):
        SolveRequest.model_validate({"assessment_id": 0})
    with pytest.raises(ValidationError):
        SolveRequest.model_validate({"assessment_id": 1, "parent_plan_id": 0})
    SolveRequest.model_validate({"assessment_id": 1, "parent_plan_id": None})


def test_patch_omitted_versus_explicit_null() -> None:
    expected = "2026-12-10T05:00:00Z"
    GroupPatch.model_validate({"expected_updated_at": expected})
    GroupPatch.model_validate({"expected_updated_at": expected, "name": "Baru"})
    with pytest.raises(ValidationError):
        GroupPatch.model_validate({"expected_updated_at": expected, "name": None})
    with pytest.raises(ValidationError):
        GroupPatch.model_validate({"expected_updated_at": expected, "lat": -7.5})
    with pytest.raises(ValidationError):
        GroupPatch.model_validate({"expected_updated_at": expected, "lng": 110.4})


def test_fingerprint_validation() -> None:
    Fingerprint.model_validate({"snapshot_content_hash": "h", "inventory_revision": 0, "assessment_revision": 0})
    with pytest.raises(ValidationError):
        Fingerprint.model_validate({"snapshot_content_hash": "h", "inventory_revision": -1, "assessment_revision": 0})
    with pytest.raises(ValidationError):
        Fingerprint.model_validate({"snapshot_content_hash": "h", "inventory_revision": True, "assessment_revision": 0})


def test_mock_fixtures_validate_against_shared_dto() -> None:
    magma = MagmaSnapshot.model_validate(fixture("magma_mock.json"))
    location = LocationEvidence.model_validate(fixture("location_awareness_mock.json"))
    assessment = PlanningAssessment.model_validate(fixture("planning_assessment_mock.json"))
    solver = SolverResult.model_validate(fixture("solver_result_mock.json"))
    plan = Plan.model_validate(fixture("plan_mock.json"))
    assert magma.source.attribution is None
    assert location.status == "UNKNOWN"
    assert assessment.status == "VERIFIED"
    assert solver.summary.total_allocated == 100
    assert plan.status == "DRAFT"
    with pytest.raises(ValidationError):
        MagmaSnapshot.model_validate({**fixture("magma_mock.json"), "source": {**magma.source.model_dump(), "freshness": "FRESH_NOW"}})


def test_plan_summary_invariants() -> None:
    plan = Plan.model_validate(fixture("plan_mock.json"))
    summary = plan.summary
    assert summary.total_livestock_all == summary.total_livestock_ready + summary.total_livestock_not_ready
    assert summary.total_livestock_ready == summary.total_ready_eligible + summary.total_ready_excluded
    assert summary.total_allocated == sum(allocation.count for allocation in plan.allocations)
    assert summary.total_allocated == summary.used_vehicle_capacity == summary.used_shelter_capacity
    assert summary.total_unallocated_all == sum(item.unallocated_count for item in plan.unallocated)
    assert summary.total_unallocated_ready == summary.total_livestock_ready - summary.total_allocated
