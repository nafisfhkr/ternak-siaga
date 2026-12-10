import pytest
from pydantic import ValidationError

from app.schemas import ExclusionCreate, GroupCreate, GroupPatch, SolveRequest


def test_unknown_request_field_rejected() -> None:
    with pytest.raises(ValidationError):
        SolveRequest.model_validate({"assessment_id": 1, "priority": 3})


def test_exclusion_requires_dimension() -> None:
    with pytest.raises(ValidationError):
        ExclusionCreate(group_id=None, vehicle_id=None, shelter_id=None, reason="test")


def test_group_bounds_and_bool_as_integer_rejected() -> None:
    base = dict(group_code="A", name="A", lat=-7.5, lng=110.4, verified_count=1, is_ready=True, priority=2)
    GroupCreate.model_validate(base)
    with pytest.raises(ValidationError):
        GroupCreate.model_validate({**base, "verified_count": True})


def test_patch_rejects_null_for_non_nullable_field() -> None:
    with pytest.raises(ValidationError):
        GroupPatch.model_validate({"expected_updated_at": "2026-12-10T05:00:00Z", "name": None})
