"""DTO murni lintas service. Tidak bergantung pada ORM, FastAPI, atau jaringan."""

from datetime import date, datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    model_validator,
)


class DTO(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Role(StrEnum):
    OPERATOR = "operator"
    COORDINATOR = "coordinator"
    PETERNAK = "peternak"


class MagmaSourceMode(StrEnum):
    LIVE = "LIVE"
    HISTORICAL = "HISTORICAL"
    MOCK = "MOCK"


class InventorySourceMode(StrEnum):
    VERIFIED_FIELD = "VERIFIED_FIELD"
    SIMULATION = "SIMULATION"


class PlanMode(StrEnum):
    OPERATIONAL = "OPERATIONAL"
    SIMULATION = "SIMULATION"


class Freshness(StrEnum):
    FRESH = "FRESH"
    STALE = "STALE"
    UNAVAILABLE = "UNAVAILABLE"


class AssessmentStatus(StrEnum):
    VERIFIED = "VERIFIED"
    STALE = "STALE"


class PlanStatus(StrEnum):
    DRAFT = "DRAFT"
    APPROVED = "APPROVED"
    STALE = "STALE"
    SUPERSEDED = "SUPERSEDED"


class SolverStageStatus(StrEnum):
    OPTIMAL = "OPTIMAL"
    FEASIBLE = "FEASIBLE"
    UNKNOWN = "UNKNOWN"
    INFEASIBLE = "INFEASIBLE"
    MODEL_INVALID = "MODEL_INVALID"
    NOT_RUN = "NOT_RUN"


class SourceModes(DTO):
    magma_source_mode: MagmaSourceMode
    inventory_source_mode: InventorySourceMode
    plan_mode: PlanMode


class SourceMeta(DTO):
    magma_source_mode: MagmaSourceMode
    freshness: Freshness
    attribution: str | None
    source_label: str
    source_ref: str | None
    published_date: date | None = None
    published_at: datetime | None
    fetched_at: datetime | None
    last_checked_at: datetime | None
    sync_status: Literal["OK", "ERROR", "NOT_CHECKED"]
    disclaimer: str


class MagmaSnapshot(DTO):
    id: StrictInt = Field(gt=0)
    volcano_code: str
    volcano_name: str
    volcano_lat: float | None
    volcano_lng: float | None
    status_level: str | None
    recommendation_text: str | None
    geometry_geojson: dict[str, Any] | None
    content_hash: str
    source: SourceMeta
    inventory_source_mode: InventorySourceMode
    plan_mode: PlanMode


class KrbRecord(DTO):
    label: str
    volcano_code: str | None
    layer_ref: str | None


class LocationEvidence(DTO):
    id: StrictInt | None = Field(gt=0)
    entity_type: Literal["GROUP", "SHELTER"]
    entity_id: StrictInt = Field(gt=0)
    lat: float
    lng: float
    status: Literal["AVAILABLE", "UNKNOWN"]
    krb_records: list[KrbRecord]
    source: SourceMeta | None
    needs_operator_review: StrictBool
    note: str


class Staging(DTO):
    status: Literal["NONE", "PENDING_REVIEW", "ACCEPTED", "REJECTED"]
    staging_revision: StrictInt = Field(ge=0)
    reported_count: StrictInt | None
    reported_is_ready: StrictBool | None
    reported_notes: str | None
    reported_lat: float | None = Field(default=None, ge=-90, le=90, allow_inf_nan=False)
    reported_lng: float | None = Field(default=None, ge=-180, le=180, allow_inf_nan=False)
    reported_ready_at: datetime | None
    review_note: str | None


class LivestockGroup(DTO):
    id: StrictInt = Field(gt=0)
    group_code: str
    name: str
    species: Literal["sapi"]
    lat: float
    lng: float
    verified_count: StrictInt = Field(ge=0, le=100000)
    is_ready: StrictBool
    priority: Literal[1, 2, 3]
    staging: Staging | None
    updated_at: datetime


class Vehicle(DTO):
    id: StrictInt = Field(gt=0)
    label: str
    compatible_species: Literal["sapi"]
    capacity_per_trip: StrictInt = Field(ge=1, le=100000)
    remaining_permitted_trips: StrictInt = Field(ge=0, le=1000)
    is_available: StrictBool
    total_effective_capacity: StrictInt = Field(ge=0)
    updated_at: datetime


class Shelter(DTO):
    id: StrictInt = Field(gt=0)
    name: str
    compatible_species: Literal["sapi"]
    lat: float
    lng: float
    remaining_capacity: StrictInt = Field(ge=0, le=100000)
    is_verified: StrictBool
    updated_at: datetime


class ExclusionRule(DTO):
    id: StrictInt = Field(gt=0)
    group_id: StrictInt | None = Field(gt=0)
    vehicle_id: StrictInt | None = Field(gt=0)
    shelter_id: StrictInt | None = Field(gt=0)
    reason: str
    updated_at: datetime

    @model_validator(mode="after")
    def has_dimension(self) -> "ExclusionRule":
        if self.group_id is self.vehicle_id is self.shelter_id is None:
            raise ValueError("At least one exclusion dimension is required")
        return self


class Fingerprint(DTO):
    snapshot_content_hash: str
    inventory_revision: StrictInt = Field(ge=0)
    assessment_revision: StrictInt = Field(ge=0)


class Highlight(DTO):
    entity_type: Literal["RADIUS_KM", "SECTOR", "RIVER_AREA"]
    text: str
    start_idx: StrictInt = Field(ge=0)
    end_idx: StrictInt = Field(ge=0)
    normalized: str | list[str] | None
    normalized_km: float | None


class EntityAssessment(DTO):
    entity_id: StrictInt = Field(gt=0)
    distance_to_volcano_km: float | None
    bearing_from_volcano: str | None
    spatial_relation: Literal["INSIDE", "OUTSIDE", "WITHIN_EXTRACTED_RADIUS", "UNKNOWN"]
    location_evidence: LocationEvidence | None
    suggested_priority: StrictInt | None
    needs_operator_review: StrictBool
    note: str


class ReviewDecision(DTO):
    item_key: str
    action: Literal["INCLUDE", "EXCLUDE", "CONFIRM"]
    priority: Literal[1, 2, 3] | None
    reason: str
    evidence_refs: list[str]
    valid_until: datetime


class ReviewItem(DTO):
    item_key: str
    entity_type: Literal["GROUP", "VEHICLE", "SHELTER", "EXCLUSIONS", "DIRECTIVE"]
    entity_id: StrictInt | None = Field(gt=0)
    status: Literal["NEEDS_REVIEW", "REUSABLE"]
    reason_codes: list[str]
    previous_decision_ref: str | None
    previous_decision: ReviewDecision | None


class VerifiedPriority(DTO):
    group_id: StrictInt = Field(gt=0)
    priority: Literal[1, 2, 3]


class VerifiedConstraints(DTO):
    exclusion_rule_ids: list[StrictInt]
    directive_confirmed: StrictBool


class ExclusionReason(DTO):
    item_key: str
    reason: str


class PlanningAssessment(DTO):
    id: StrictInt = Field(gt=0)
    volcano_code: str
    snapshot_id: StrictInt = Field(gt=0)
    fingerprint: Fingerprint
    source_modes: SourceModes
    status: AssessmentStatus
    eligible_group_ids: list[StrictInt]
    eligible_vehicle_ids: list[StrictInt]
    eligible_shelter_ids: list[StrictInt]
    verified_priorities: list[VerifiedPriority]
    verified_constraints: VerifiedConstraints
    location_evidence_refs: list[str]
    exclusion_reasons: list[ExclusionReason]
    reviewed_items: list[str]
    reused_decision_refs: list[str]
    directive_note: str
    confirmed_by: StrictInt = Field(gt=0)
    confirmed_at: datetime
    valid_until: datetime
    invalidated_plan_ids: list[StrictInt]


class SolverGroup(DTO):
    id: StrictInt = Field(gt=0)
    name: str
    verified_count: StrictInt = Field(ge=0)
    is_ready: StrictBool
    is_eligible: StrictBool
    priority: Literal[1, 2, 3] | None


class SolverVehicle(DTO):
    id: StrictInt = Field(gt=0)
    label: str
    capacity_per_trip: StrictInt = Field(ge=1)
    remaining_permitted_trips: StrictInt = Field(ge=0)
    is_available: StrictBool
    is_eligible: StrictBool
    compatible_species: Literal["sapi"]


class SolverShelter(DTO):
    id: StrictInt = Field(gt=0)
    name: str
    remaining_capacity: StrictInt = Field(ge=0)
    is_verified: StrictBool
    is_eligible: StrictBool
    compatible_species: Literal["sapi"]


class SolverInput(DTO):
    snapshot_id: StrictInt = Field(gt=0)
    assessment_id: StrictInt = Field(gt=0)
    fingerprint: Fingerprint
    groups: list[SolverGroup]
    vehicles: list[SolverVehicle]
    shelters: list[SolverShelter]
    exclusions: list[ExclusionRule]


class SolverMeta(DTO):
    overall_status: Literal["OPTIMAL", "FEASIBLE"]
    stage1_allocation_status: SolverStageStatus
    stage2_priority_status: SolverStageStatus
    allocation_optimal: StrictBool
    priority_optimal_for_incumbent: StrictBool
    allocation_objective: StrictInt = Field(ge=0)
    priority_objective: StrictInt = Field(ge=0)
    solve_time_ms: StrictInt = Field(ge=0)
    time_limit_stage1_sec: float
    time_limit_stage2_sec: float
    aggregate_capacity_disclaimer: str


class PlanSummary(DTO):
    total_livestock_all: StrictInt = Field(ge=0)
    total_livestock_ready: StrictInt = Field(ge=0)
    total_livestock_not_ready: StrictInt = Field(ge=0)
    total_ready_eligible: StrictInt = Field(ge=0)
    total_ready_excluded: StrictInt = Field(ge=0)
    total_allocated: StrictInt = Field(ge=0)
    total_unallocated_ready: StrictInt = Field(ge=0)
    total_unallocated_all: StrictInt = Field(ge=0)
    total_vehicle_capacity: StrictInt = Field(ge=0)
    used_vehicle_capacity: StrictInt = Field(ge=0)
    total_shelter_capacity: StrictInt = Field(ge=0)
    used_shelter_capacity: StrictInt = Field(ge=0)
    transport_shortfall: StrictInt = Field(ge=0)
    shelter_shortfall: StrictInt = Field(ge=0)


class Allocation(DTO):
    group_id: StrictInt = Field(gt=0)
    group_name: str
    vehicle_id: StrictInt = Field(gt=0)
    vehicle_label: str
    shelter_id: StrictInt = Field(gt=0)
    shelter_name: str
    count: StrictInt = Field(gt=0)


class UnallocatedReason(DTO):
    code: str
    message: str


class Unallocated(DTO):
    group_id: StrictInt = Field(gt=0)
    group_name: str
    priority: Literal[1, 2, 3] | None
    verified_count: StrictInt = Field(ge=0)
    allocated_count: StrictInt = Field(ge=0)
    unallocated_count: StrictInt = Field(ge=0)
    is_ready: StrictBool
    is_eligible: StrictBool
    reasons: list[UnallocatedReason]


class SummaryDelta(DTO):
    total_allocated_delta: StrictInt
    total_unallocated_ready_delta: StrictInt
    shelter_shortfall_delta: StrictInt


class GroupChange(DTO):
    group_id: StrictInt = Field(gt=0)
    group_name: str
    prev_allocated: StrictInt
    next_allocated: StrictInt
    delta: StrictInt
    change_type: Literal["IMPROVED", "REDUCED", "ADDED", "REMOVED", "UNCHANGED"]


class ConstraintChange(DTO):
    item_key: str
    previous: str | None
    current: str | None
    reason: str


class PlanDiff(DTO):
    parent_plan_id: StrictInt = Field(gt=0)
    summary_delta: SummaryDelta
    group_changes: list[GroupChange]
    constraint_changes: list[ConstraintChange]


class SolverResult(DTO):
    solver_meta: SolverMeta
    summary: PlanSummary
    allocations: list[Allocation]
    unallocated: list[Unallocated]


class Plan(DTO):
    id: StrictInt = Field(gt=0)
    parent_plan_id: StrictInt | None = Field(gt=0)
    snapshot_id: StrictInt = Field(gt=0)
    assessment_id: StrictInt = Field(gt=0)
    volcano_code: str
    fingerprint: Fingerprint
    source_modes: SourceModes
    status: PlanStatus
    stale_reasons: list[str]
    directive_confirmed: StrictBool
    directive_note: str
    solver_meta: SolverMeta
    summary: PlanSummary
    allocations: list[Allocation]
    unallocated: list[Unallocated]
    diff_vs_parent: PlanDiff | None
    created_by: StrictInt = Field(gt=0)
    created_at: datetime
    approved_by: StrictInt | None = Field(gt=0)
    approved_at: datetime | None
