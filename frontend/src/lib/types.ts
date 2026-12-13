// Shared HTTP shapes from docs/API_CONTRACT.md V1.1 & backend/app/schemas.py.

export type Role = "operator" | "coordinator" | "peternak";
export type StaffRole = "operator" | "coordinator";
export type MagmaSourceMode = "LIVE" | "HISTORICAL" | "MOCK";
export type InventorySourceMode = "VERIFIED_FIELD" | "SIMULATION";
export type PlanMode = "OPERATIONAL" | "SIMULATION";
export type Freshness = "FRESH" | "STALE" | "UNAVAILABLE";
export type AssessmentStatus = "VERIFIED" | "STALE";
export type PlanStatus = "DRAFT" | "APPROVED" | "STALE" | "SUPERSEDED";
export type SolverStageStatus =
  | "OPTIMAL"
  | "FEASIBLE"
  | "UNKNOWN"
  | "INFEASIBLE"
  | "MODEL_INVALID"
  | "NOT_RUN";
export type ExtractionMode = "OFFICIAL_GEOMETRY" | "REGEX_EXTRACTION" | "MANUAL_ONLY";
export type SpatialRelation = "INSIDE" | "OUTSIDE" | "WITHIN_EXTRACTED_RADIUS" | "UNKNOWN";

export interface ListResponse<T> {
  items: T[];
  total: number;
}

export interface HealthResponse {
  status: "ok";
  service: "ternaksiaga-api";
  magma_source_mode: MagmaSourceMode;
  inventory_source_mode: InventorySourceMode;
  plan_mode: PlanMode;
  features: {
    peternak_portal: boolean;
    location_awareness: boolean;
  };
  timestamp: string;
}

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
}

// ============================================================================
// Auth (Staff & Peternak P1)
// ============================================================================

export interface LoginRequest {
  username: string;
  password: string;
}

export interface StaffUser {
  id: number;
  username: string;
  role: StaffRole;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  expires_in_sec: number;
  user: StaffUser;
}

export type UserMe = StaffUser;

export interface PeternakAuthRequest {
  group_code: string;
  pin: string;
}

export interface PeternakAuthResponse {
  access_token: string;
  token_type: "bearer";
  expires_in_sec: number;
  group: {
    id: number;
    group_code: string;
    name: string;
  };
}

// ============================================================================
// MAGMA & Location Awareness
// ============================================================================

export interface SourceMeta {
  magma_source_mode: MagmaSourceMode;
  freshness: Freshness;
  attribution: string | null;
  source_label: string;
  source_ref: string | null;
  published_date: string | null;
  published_at: string | null;
  fetched_at: string | null;
  last_checked_at: string | null;
  sync_status: "OK" | "ERROR" | "NOT_CHECKED";
  disclaimer: string;
}

export interface VolcanoItem {
  volcano_code: string;
  volcano_name: string;
  province: string | null;
  lat: number | null;
  lng: number | null;
  latest_status_level: string | null;
}

export interface VolcanoesResponse {
  default_volcano_code: string;
  magma_source_mode: MagmaSourceMode;
  items: VolcanoItem[];
  total: number;
}

export interface MagmaSnapshot {
  id: number;
  volcano_code: string;
  volcano_name: string;
  volcano_lat: number | null;
  volcano_lng: number | null;
  status_level: string | null;
  recommendation_text: string | null;
  geometry_geojson: Record<string, unknown> | null;
  content_hash: string;
  source: SourceMeta;
  inventory_source_mode: InventorySourceMode;
  plan_mode: PlanMode;
}

export interface MagmaRefreshResponse {
  snapshot: MagmaSnapshot;
  content_changed: boolean;
  invalidated_plan_ids: number[];
}

export interface KrbRecord {
  label: string;
  volcano_code: string | null;
  layer_ref: string | null;
}

export interface LocationEvidence {
  id: number | null;
  entity_type: "GROUP" | "SHELTER";
  entity_id: number;
  lat: number;
  lng: number;
  status: "AVAILABLE" | "UNKNOWN";
  krb_records: KrbRecord[];
  source: SourceMeta | null;
  needs_operator_review: boolean;
  note: string;
}

export interface LocationRefreshEntity {
  entity_type: "GROUP" | "SHELTER";
  entity_id: number;
}

export interface LocationRefreshRequest {
  entities: LocationRefreshEntity[];
}

export interface LocationRefreshResponse {
  items: LocationEvidence[];
  total: number;
  invalidated_plan_ids: number[];
}

// ============================================================================
// Inventory & Staging Buffer
// ============================================================================

export interface Staging {
  status: "NONE" | "PENDING_REVIEW" | "ACCEPTED" | "REJECTED";
  staging_revision: number;
  reported_count: number | null;
  reported_is_ready: boolean | null;
  reported_notes: string | null;
  reported_lat: number | null;
  reported_lng: number | null;
  reported_ready_at: string | null;
  review_note: string | null;
}

export interface LivestockGroup {
  id: number;
  group_code: string;
  name: string;
  species: "sapi";
  lat: number;
  lng: number;
  verified_count: number;
  is_ready: boolean;
  priority: 1 | 2 | 3;
  staging: Staging | null;
  updated_at: string;
}

export interface GroupCreate {
  group_code: string;
  name: string;
  lat: number;
  lng: number;
  verified_count: number;
  is_ready: boolean;
  priority: 1 | 2 | 3;
  species?: "sapi";
  pin?: string | null;
}

export interface GroupPatch {
  expected_updated_at: string;
  name?: string;
  lat?: number;
  lng?: number;
  verified_count?: number;
  is_ready?: boolean;
  priority?: 1 | 2 | 3;
  pin?: string;
}

export interface AcceptStagingRequest {
  expected_staging_revision: number;
  review_note?: string | null;
}

export interface RejectStagingRequest {
  expected_staging_revision: number;
  review_note: string;
}

export interface Vehicle {
  id: number;
  label: string;
  compatible_species: "sapi";
  capacity_per_trip: number;
  remaining_permitted_trips: number;
  is_available: boolean;
  total_effective_capacity: number;
  updated_at: string;
}

export interface VehicleCreate {
  label: string;
  compatible_species?: "sapi";
  capacity_per_trip: number;
  remaining_permitted_trips: number;
  is_available: boolean;
}

export interface VehiclePatch {
  expected_updated_at: string;
  label?: string;
  compatible_species?: "sapi";
  capacity_per_trip?: number;
  remaining_permitted_trips?: number;
  is_available?: boolean;
}

export interface Shelter {
  id: number;
  name: string;
  compatible_species: "sapi";
  lat: number;
  lng: number;
  remaining_capacity: number;
  is_verified: boolean;
  updated_at: string;
}

export interface ShelterCreate {
  name: string;
  compatible_species?: "sapi";
  lat: number;
  lng: number;
  remaining_capacity: number;
  is_verified: boolean;
}

export interface ShelterPatch {
  expected_updated_at: string;
  name?: string;
  compatible_species?: "sapi";
  lat?: number;
  lng?: number;
  remaining_capacity?: number;
  is_verified?: boolean;
}

export interface ExclusionRule {
  id: number;
  group_id: number | null;
  vehicle_id: number | null;
  shelter_id: number | null;
  reason: string;
  updated_at: string;
}

export interface ExclusionCreate {
  group_id: number | null;
  vehicle_id: number | null;
  shelter_id: number | null;
  reason: string;
}

// ============================================================================
// Portal Peternak (P1)
// ============================================================================

export interface GroupPublic {
  id: number;
  group_code: string;
  name: string;
  species: "sapi";
  verified_count: number;
  is_ready: boolean;
  priority: 1 | 2 | 3;
  staging: Staging | null;
}

export interface PickupAssignment {
  vehicle_label: string;
  shelter_name: string;
  count: number;
}

export interface PickupPlanPublic {
  plan_id: number;
  plan_status: "APPROVED";
  approved_at: string;
  allocated_count: number;
  unallocated_count: number;
  assignments: PickupAssignment[];
  notice: string;
  plan_mode: PlanMode;
}

export interface PlanNotice {
  code: string;
  message: string;
}

export interface PeternakStatusResponse {
  group: GroupPublic;
  pickup_plan: PickupPlanPublic | null;
  plan_notice: PlanNotice | null;
  magma_summary: MagmaSnapshot | null;
  plan_mode: PlanMode;
}

export interface PeternakConfirmRequest {
  reported_count: number;
  reported_is_ready: boolean;
  reported_notes?: string | null;
  reported_lat?: number | null;
  reported_lng?: number | null;
}

export interface PeternakConfirmResponse {
  group_id: number;
  staging: Staging;
  message: string;
}

// ============================================================================
// Planning Assessment, Evaluation & Solver Plans
// ============================================================================

export interface Fingerprint {
  snapshot_content_hash: string;
  inventory_revision: number;
  assessment_revision: number;
}

export interface PreviewFingerprint {
  snapshot_content_hash: string | null;
  inventory_revision: number;
  assessment_revision: number;
}

export interface ReviewDecision {
  item_key: string;
  action: "INCLUDE" | "EXCLUDE" | "CONFIRM";
  priority: 1 | 2 | 3 | null;
  reason: string;
  evidence_refs: string[];
  valid_until: string;
}

export interface ReviewItem {
  item_key: string;
  entity_type: "GROUP" | "VEHICLE" | "SHELTER" | "EXCLUSIONS" | "DIRECTIVE";
  entity_id: number | null;
  status: "NEEDS_REVIEW" | "REUSABLE";
  reason_codes: string[];
  previous_decision_ref: string | null;
  previous_decision: ReviewDecision | null;
}

export interface Highlight {
  entity_type: "RADIUS_KM" | "SECTOR" | "RIVER_AREA";
  text: string;
  start_idx: number;
  end_idx: number;
  normalized: string | string[] | null;
  normalized_km: number | null;
}

export interface EntityAssessment {
  entity_id: number;
  distance_to_volcano_km: number | null;
  bearing_from_volcano: string | null;
  spatial_relation: SpatialRelation;
  location_evidence: LocationEvidence | null;
  suggested_priority: number | null;
  needs_operator_review: boolean;
  note: string;
}

export interface SourceModes {
  magma_source_mode: MagmaSourceMode;
  inventory_source_mode: InventorySourceMode;
  plan_mode: PlanMode;
}

export interface VerifiedPriority {
  group_id: number;
  priority: 1 | 2 | 3;
}

export interface VerifiedConstraints {
  exclusion_rule_ids: number[];
  directive_confirmed: boolean;
}

export interface ExclusionReason {
  item_key: string;
  reason: string;
}

export interface PlanningAssessment {
  id: number;
  volcano_code: string;
  snapshot_id: number;
  fingerprint: Fingerprint;
  source_modes: SourceModes;
  status: AssessmentStatus;
  eligible_group_ids: number[];
  eligible_vehicle_ids: number[];
  eligible_shelter_ids: number[];
  verified_priorities: VerifiedPriority[];
  verified_constraints: VerifiedConstraints;
  location_evidence_refs: string[];
  exclusion_reasons: ExclusionReason[];
  reviewed_items: string[];
  reused_decision_refs: string[];
  directive_note: string;
  confirmed_by: number;
  confirmed_at: string;
  valid_until: string;
  invalidated_plan_ids: number[];
}

export interface PlanningAssessmentDetail extends PlanningAssessment {
  decisions: ReviewDecision[];
  snapshot: MagmaSnapshot;
  stale_reasons: string[];
}

export interface SolverMeta {
  overall_status: "OPTIMAL" | "FEASIBLE";
  stage1_allocation_status: SolverStageStatus;
  stage2_priority_status: SolverStageStatus;
  allocation_optimal: boolean;
  priority_optimal_for_incumbent: boolean;
  allocation_objective: number;
  priority_objective: number;
  solve_time_ms: number;
  time_limit_stage1_sec: number;
  time_limit_stage2_sec: number;
  aggregate_capacity_disclaimer: string;
}

export interface PlanSummary {
  total_livestock_all: number;
  total_livestock_ready: number;
  total_livestock_not_ready: number;
  total_ready_eligible: number;
  total_ready_excluded: number;
  total_allocated: number;
  total_unallocated_ready: number;
  total_unallocated_all: number;
  total_vehicle_capacity: number;
  used_vehicle_capacity: number;
  total_shelter_capacity: number;
  used_shelter_capacity: number;
  transport_shortfall: number;
  shelter_shortfall: number;
}

export interface Allocation {
  group_id: number;
  group_name: string;
  vehicle_id: number;
  vehicle_label: string;
  shelter_id: number;
  shelter_name: string;
  count: number;
}

export interface Unallocated {
  group_id: number;
  group_name: string;
  priority: 1 | 2 | 3 | null;
  verified_count: number;
  allocated_count: number;
  unallocated_count: number;
  is_ready: boolean;
  is_eligible: boolean;
  reasons: Array<{ code: string; message: string }>;
}

export interface PlanDiff {
  parent_plan_id: number;
  summary_delta: {
    total_allocated_delta: number;
    total_unallocated_ready_delta: number;
    shelter_shortfall_delta: number;
  };
  group_changes: Array<{
    group_id: number;
    group_name: string;
    prev_allocated: number;
    next_allocated: number;
    delta: number;
    change_type: "IMPROVED" | "REDUCED" | "ADDED" | "REMOVED" | "UNCHANGED";
  }>;
  constraint_changes: Array<{
    item_key: string;
    previous: string | null;
    current: string | null;
    reason: string;
  }>;
}

export interface Plan {
  id: number;
  parent_plan_id: number | null;
  snapshot_id: number;
  assessment_id: number;
  volcano_code: string;
  fingerprint: Fingerprint;
  source_modes: SourceModes;
  status: PlanStatus;
  stale_reasons: string[];
  directive_confirmed: boolean;
  directive_note: string;
  solver_meta: SolverMeta;
  summary: PlanSummary;
  allocations: Allocation[];
  unallocated: Unallocated[];
  diff_vs_parent: PlanDiff | null;
  created_by: number;
  created_at: string;
  approved_by: number | null;
  approved_at: string | null;
}

export type PlanListItem = Pick<
  Plan,
  | "id"
  | "parent_plan_id"
  | "snapshot_id"
  | "assessment_id"
  | "volcano_code"
  | "status"
  | "stale_reasons"
  | "source_modes"
  | "summary"
  | "created_at"
  | "approved_at"
>;

export interface ApprovePlanResponse {
  id: number;
  status: "APPROVED";
  plan_mode: PlanMode;
  superseded_plan_id: number | null;
  approved_by: number;
  approved_at: string;
}

export interface ConfirmAssessmentRequest {
  snapshot_id: number;
  expected_fingerprint: Fingerprint;
  directive_confirmed: boolean;
  directive_note: string;
  decisions: ReviewDecision[];
  reuse_decision_refs: string[];
}

export interface SolveRequest {
  assessment_id: number;
  parent_plan_id?: number | null;
}

export interface PreviewInventory {
  groups: LivestockGroup[];
  vehicles: Vehicle[];
  shelters: Shelter[];
  exclusions: ExclusionRule[];
}

export interface EvaluateResponse {
  snapshot_id: number | null;
  snapshot: MagmaSnapshot | null;
  fingerprint: PreviewFingerprint;
  plan_mode: PlanMode;
  extraction_mode: ExtractionMode;
  source_text: string | null;
  highlights: Highlight[];
  max_extracted_radius_km: number | null;
  group_assessments: EntityAssessment[];
  shelter_assessments: EntityAssessment[];
  inventory: PreviewInventory;
  review_items: ReviewItem[];
  review_summary: { needs_review: number; reusable: number };
  can_confirm: boolean;
  blockers: Array<{ code: string; message: string }>;
  disclaimer: string;
}
