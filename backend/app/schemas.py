"""HTTP DTO untuk kontrak internal V1.1; model response bersama di contracts."""

import re
from datetime import datetime
from typing import Any, Literal

from pydantic import Field, StrictBool, StrictInt, field_validator, model_validator

from app.services.contracts import (
    DTO,
    EntityAssessment,
    ExclusionRule,
    Fingerprint,
    Highlight,
    InventorySourceMode,
    LivestockGroup,
    LocationEvidence,
    MagmaSnapshot,
    MagmaSourceMode,
    Plan,
    PlanMode,
    PlanningAssessment,
    ReviewDecision,
    ReviewItem,
    Shelter,
    Staging,
    Vehicle,
)


class ErrorBody(DTO):
    code: str
    message: str
    details: dict[str, Any]


class ErrorEnvelope(DTO):
    error: ErrorBody


class Features(DTO):
    peternak_portal: StrictBool
    location_awareness: StrictBool


class LoginRequest(DTO):
    username: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1, max_length=256)


class StaffUser(DTO):
    id: StrictInt = Field(gt=0)
    username: str
    role: Literal["operator", "coordinator"]


class LoginResponse(DTO):
    access_token: str
    token_type: Literal["bearer"]
    expires_in_sec: StrictInt = Field(gt=0)
    user: StaffUser


class PeternakLoginRequest(DTO):
    group_code: str = Field(min_length=1, max_length=40)
    pin: str = Field(pattern=r"^\d{6}$")


class PeternakLoginGroup(DTO):
    id: StrictInt = Field(gt=0)
    group_code: str
    name: str


class PeternakLoginResponse(DTO):
    access_token: str
    token_type: Literal["bearer"]
    expires_in_sec: StrictInt = Field(gt=0)
    group: PeternakLoginGroup


class PeternakGroupPublic(DTO):
    id: StrictInt = Field(gt=0)
    group_code: str
    name: str
    species: Literal["sapi"]
    verified_count: StrictInt = Field(ge=0, le=100000)
    is_ready: StrictBool
    priority: Literal[1, 2, 3]
    staging: Staging


class PickupAssignment(DTO):
    vehicle_label: str
    shelter_name: str
    count: StrictInt = Field(gt=0)


class PickupPlanPublic(DTO):
    plan_id: StrictInt = Field(gt=0)
    plan_status: Literal["APPROVED"]
    approved_at: datetime
    allocated_count: StrictInt = Field(ge=0)
    unallocated_count: StrictInt = Field(ge=0)
    assignments: list[PickupAssignment]
    notice: str
    plan_mode: PlanMode


class PeternakPlanNotice(DTO):
    code: str
    message: str


class PeternakStatusResponse(DTO):
    group: PeternakGroupPublic
    pickup_plan: PickupPlanPublic | None
    plan_notice: PeternakPlanNotice | None
    magma_summary: MagmaSnapshot | None
    plan_mode: PlanMode


class PeternakConfirmRequest(DTO):
    reported_count: StrictInt = Field(ge=0, le=100000)
    reported_is_ready: StrictBool
    reported_notes: str | None = Field(default=None, max_length=1000)
    reported_lat: float | None = Field(default=None, ge=-90, le=90, allow_inf_nan=False)
    reported_lng: float | None = Field(default=None, ge=-180, le=180, allow_inf_nan=False)

    @field_validator("reported_notes")
    @classmethod
    def normalize_reported_notes(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def coordinate_pair(self) -> "PeternakConfirmRequest":
        if (self.reported_lat is None) != (self.reported_lng is None):
            raise ValueError("Koordinat latitude dan longitude harus dikirim berpasangan.")
        return self


class PeternakConfirmResponse(DTO):
    group_id: StrictInt = Field(gt=0)
    staging: Staging
    message: str


class HealthResponse(DTO):
    status: Literal["ok"]
    service: Literal["ternaksiaga-api"]
    magma_source_mode: MagmaSourceMode
    inventory_source_mode: InventorySourceMode
    plan_mode: PlanMode
    features: Features
    timestamp: datetime


class GroupCreate(DTO):
    group_code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    verified_count: StrictInt = Field(ge=0, le=100000)
    is_ready: StrictBool
    priority: Literal[1, 2, 3]
    species: Literal["sapi"] = "sapi"
    pin: str | None = None

    @field_validator("pin")
    @classmethod
    def validate_create_pin(cls, value: str | None) -> str | None:
        if value is not None and not re.fullmatch(r"\d{6}", value):
            raise ValueError("PIN peternak harus tepat 6 digit angka.")
        return value


class GroupPatch(DTO):
    expected_updated_at: datetime
    name: str | None = Field(default=None, min_length=1, max_length=120)
    lat: float | None = Field(default=None, ge=-90, le=90, allow_inf_nan=False)
    lng: float | None = Field(default=None, ge=-180, le=180, allow_inf_nan=False)
    verified_count: StrictInt | None = Field(default=None, ge=0, le=100000)
    is_ready: StrictBool | None = None
    priority: Literal[1, 2, 3] | None = None
    pin: str | None = None

    @field_validator("pin")
    @classmethod
    def validate_patch_pin(cls, value: str | None) -> str | None:
        if value is not None and not re.fullmatch(r"\d{6}", value):
            raise ValueError("PIN peternak harus tepat 6 digit angka.")
        return value

    @model_validator(mode="after")
    def coordinates_together(self) -> "GroupPatch":
        fields = self.model_fields_set
        if any(getattr(self, field) is None for field in fields if field != "expected_updated_at"):
            raise ValueError("PATCH fields cannot be null")
        if ("lat" in fields) != ("lng" in fields):
            raise ValueError("lat and lng must be updated together")
        return self


class VehicleCreate(DTO):
    label: str = Field(min_length=1, max_length=120)
    compatible_species: Literal["sapi"] = "sapi"
    capacity_per_trip: StrictInt = Field(ge=1, le=100000)
    remaining_permitted_trips: StrictInt = Field(ge=0, le=1000)
    is_available: StrictBool


class VehiclePatch(DTO):
    expected_updated_at: datetime
    label: str | None = Field(default=None, min_length=1, max_length=120)
    compatible_species: Literal["sapi"] | None = None
    capacity_per_trip: StrictInt | None = Field(default=None, ge=1, le=100000)
    remaining_permitted_trips: StrictInt | None = Field(default=None, ge=0, le=1000)
    is_available: StrictBool | None = None

    @model_validator(mode="after")
    def no_null_updates(self) -> "VehiclePatch":
        if any(getattr(self, field) is None for field in self.model_fields_set if field != "expected_updated_at"):
            raise ValueError("PATCH fields cannot be null")
        return self


class ShelterCreate(DTO):
    name: str = Field(min_length=1, max_length=120)
    compatible_species: Literal["sapi"] = "sapi"
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    remaining_capacity: StrictInt = Field(ge=0, le=100000)
    is_verified: StrictBool


class ShelterPatch(DTO):
    expected_updated_at: datetime
    name: str | None = Field(default=None, min_length=1, max_length=120)
    compatible_species: Literal["sapi"] | None = None
    lat: float | None = Field(default=None, ge=-90, le=90, allow_inf_nan=False)
    lng: float | None = Field(default=None, ge=-180, le=180, allow_inf_nan=False)
    remaining_capacity: StrictInt | None = Field(default=None, ge=0, le=100000)
    is_verified: StrictBool | None = None

    @model_validator(mode="after")
    def coordinates_together(self) -> "ShelterPatch":
        fields = self.model_fields_set
        if any(getattr(self, field) is None for field in fields if field != "expected_updated_at"):
            raise ValueError("PATCH fields cannot be null")
        if ("lat" in fields) != ("lng" in fields):
            raise ValueError("lat and lng must be updated together")
        return self


class ExclusionCreate(DTO):
    group_id: StrictInt | None = Field(gt=0)
    vehicle_id: StrictInt | None = Field(gt=0)
    shelter_id: StrictInt | None = Field(gt=0)
    reason: str = Field(min_length=1, max_length=1000)

    @model_validator(mode="after")
    def has_dimension(self) -> "ExclusionCreate":
        if self.group_id is self.vehicle_id is self.shelter_id is None:
            raise ValueError("At least one exclusion dimension is required")
        return self


class AcceptStagingRequest(DTO):
    expected_staging_revision: StrictInt = Field(ge=0)
    review_note: str | None = Field(default=None, max_length=1000)

    @field_validator("review_note")
    @classmethod
    def normalize_review_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class RejectStagingRequest(DTO):
    expected_staging_revision: StrictInt = Field(ge=0)
    review_note: str = Field(min_length=1, max_length=1000)

    @field_validator("review_note")
    @classmethod
    def require_nonblank_review_note(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Catatan penolakan wajib diisi.")
        return normalized


class ConfirmAssessmentRequest(DTO):
    snapshot_id: StrictInt = Field(gt=0)
    expected_fingerprint: Fingerprint
    directive_confirmed: StrictBool
    directive_note: str = Field(min_length=1, max_length=1000)
    decisions: list[ReviewDecision]
    reuse_decision_refs: list[str]


class SolveRequest(DTO):
    assessment_id: StrictInt = Field(gt=0)
    parent_plan_id: StrictInt | None = Field(default=None, gt=0)


class PreviewFingerprint(DTO):
    snapshot_content_hash: str | None
    inventory_revision: StrictInt = Field(ge=0)
    assessment_revision: StrictInt = Field(ge=0)


class PreviewInventory(DTO):
    groups: list[LivestockGroup]
    vehicles: list[Vehicle]
    shelters: list[Shelter]
    exclusions: list[ExclusionRule]


class ReviewSummary(DTO):
    needs_review: StrictInt = Field(ge=0)
    reusable: StrictInt = Field(ge=0)


class Blocker(DTO):
    code: str
    message: str


class EvaluateResponse(DTO):
    snapshot_id: StrictInt | None = Field(gt=0)
    snapshot: MagmaSnapshot | None
    fingerprint: PreviewFingerprint
    plan_mode: PlanMode
    extraction_mode: Literal["OFFICIAL_GEOMETRY", "REGEX_EXTRACTION", "MANUAL_ONLY"]
    source_text: str | None
    highlights: list[Highlight]
    max_extracted_radius_km: float | None
    group_assessments: list[EntityAssessment]
    shelter_assessments: list[EntityAssessment]
    inventory: PreviewInventory
    review_items: list[ReviewItem]
    review_summary: ReviewSummary
    can_confirm: StrictBool
    blockers: list[Blocker]
    disclaimer: str


__all__ = [
    "AcceptStagingRequest",
    "ConfirmAssessmentRequest",
    "ErrorEnvelope",
    "EvaluateResponse",
    "ExclusionCreate",
    "ExclusionRule",
    "GroupCreate",
    "GroupPatch",
    "HealthResponse",
    "LivestockGroup",
    "LocationEvidence",
    "LoginRequest",
    "LoginResponse",
    "MagmaSnapshot",
    "Plan",
    "PlanningAssessment",
    "RejectStagingRequest",
    "Shelter",
    "ShelterCreate",
    "ShelterPatch",
    "SolveRequest",
    "StaffUser",
    "Vehicle",
    "VehicleCreate",
    "VehiclePatch",
]
